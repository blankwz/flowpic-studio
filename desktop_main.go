package main

import (
	"bytes"
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"mime"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

//go:embed all:dist
var embeddedDist embed.FS

const (
	defaultPort = 17389
	healthPath  = "/__flowpic_health"
	ssePath     = "/__flowpic_sse"
	magpieProxy = "/__magpie/"
	healthToken = "flowpic-studio-v3.2.0"
)

const heartbeatScript = `<script>(function(){try{var es=new EventSource('/__flowpic_sse');window.addEventListener('beforeunload',function(){try{es.close();}catch(e){}});}catch(e){}})();</script>`

type lifecycleTracker struct {
	active        atomic.Int32
	everConnected atomic.Bool
	mu            sync.Mutex
	lastZeroAt    time.Time
	startedAt     time.Time
}

func newLifecycleTracker() *lifecycleTracker {
	return &lifecycleTracker{startedAt: time.Now()}
}

func (l *lifecycleTracker) onConnect() {
	l.active.Add(1)
	l.everConnected.Store(true)
}

func (l *lifecycleTracker) onDisconnect() {
	if l.active.Add(-1) <= 0 {
		l.mu.Lock()
		l.lastZeroAt = time.Now()
		l.mu.Unlock()
	}
}

func (l *lifecycleTracker) shouldExit() bool {
	if l.active.Load() > 0 {
		return false
	}
	if !l.everConnected.Load() {
		// Give browser up to 45s to open and connect on slow cold starts
		return time.Since(l.startedAt) > 45*time.Second
	}
	l.mu.Lock()
	zeroAt := l.lastZeroAt
	l.mu.Unlock()
	// Wait 4s after last tab closes so F5/Ctrl+R reloads never kill the server
	return !zeroAt.IsZero() && time.Since(zeroAt) > 4*time.Second
}

func isExistingInstance(port int) bool {
	client := &http.Client{Timeout: 400 * time.Millisecond}
	resp, err := client.Get(fmt.Sprintf("http://127.0.0.1:%d%s", port, healthPath))
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	buf := make([]byte, 32)
	n, _ := resp.Body.Read(buf)
	return resp.StatusCode == http.StatusOK && strings.TrimSpace(string(buf[:n])) == healthToken
}

func findChromiumBrowser() string {
	candidates := []string{
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Microsoft", "Edge", "Application", "msedge.exe"),
		filepath.Join(os.Getenv("ProgramFiles"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("ProgramFiles(x86)"), "Google", "Chrome", "Application", "chrome.exe"),
		filepath.Join(os.Getenv("LocalAppData"), "Google", "Chrome", "Application", "chrome.exe"),
	}
	for _, p := range candidates {
		if p != "" {
			if st, err := os.Stat(p); err == nil && !st.IsDir() {
				return p
			}
		}
	}
	for _, name := range []string{"msedge.exe", "chrome.exe"} {
		if p, err := exec.LookPath(name); err == nil {
			return p
		}
	}
	return ""
}

func getProfileDir() string {
	base := os.Getenv("LocalAppData")
	if base == "" {
		base, _ = os.UserCacheDir()
	}
	dir := filepath.Join(base, "FlowPicStudio", "WebProfile")
	_ = os.MkdirAll(dir, 0o755)
	return dir
}

func launchAppWindow(browser, url string) {
	if browser != "" {
		cmd := exec.Command(
			browser,
			"--app="+url,
			"--window-size=1440,900",
			"--user-data-dir="+getProfileDir(),
			"--no-first-run",
			"--no-default-browser-check",
			"--disable-background-mode",
			"--disable-features=Translate",
		)
		if err := cmd.Start(); err == nil {
			return
		}
	}
	// Fallback to OS default browser
	_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
}

func registerSafeMimeTypes() {
	// Guard against broken Windows registry MIME types (e.g. .js mapped to text/plain)
	_ = mime.AddExtensionType(".js", "application/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".mjs", "application/javascript; charset=utf-8")
	_ = mime.AddExtensionType(".css", "text/css; charset=utf-8")
	_ = mime.AddExtensionType(".svg", "image/svg+xml")
	_ = mime.AddExtensionType(".ico", "image/x-icon")
	_ = mime.AddExtensionType(".png", "image/png")
	_ = mime.AddExtensionType(".json", "application/json; charset=utf-8")
	_ = mime.AddExtensionType(".wasm", "application/wasm")
}

var magpieHTTPClient = &http.Client{
	Timeout: 0, // Do not sever active SSE streams mid-generation
	Transport: &http.Transport{
		DialContext:           (&net.Dialer{Timeout: 5 * time.Second}).DialContext,
		ResponseHeaderTimeout: 90 * time.Second,
	},
}

func handleMagpieProxy(w http.ResponseWriter, r *http.Request) {
	rawTarget := strings.TrimSpace(r.Header.Get("X-Magpie-Target"))
	if rawTarget == "" {
		rawTarget = "http://127.0.0.1:3425"
	}
	parsed, err := url.Parse(rawTarget)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		http.Error(w, "invalid magpie target", http.StatusBadRequest)
		return
	}
	host := strings.ToLower(parsed.Hostname())
	if host != "127.0.0.1" && host != "localhost" && host != "::1" {
		http.Error(w, "magpie proxy only allows localhost targets", http.StatusForbidden)
		return
	}
	trimmedPath := "/" + strings.TrimPrefix(r.URL.Path, magpieProxy)
	allowed := (trimmedPath == "/v1/models" && r.Method == http.MethodGet) ||
		(trimmedPath == "/v1/chat/completions" && r.Method == http.MethodPost)
	if !allowed {
		http.Error(w, "magpie proxy path or method not allowed", http.StatusForbidden)
		return
	}
	// Make a direct local request instead of httputil.ReverseProxy so Go NEVER injects
	// X-Forwarded-For / Forwarded / Via headers (Magpie rejects requests carrying proxy headers with HTTP 403).
	targetURL := fmt.Sprintf("%s://%s%s", parsed.Scheme, parsed.Host, trimmedPath)
	if r.URL.RawQuery != "" {
		targetURL += "?" + r.URL.RawQuery
	}
	upReq, err := http.NewRequestWithContext(r.Context(), r.Method, targetURL, r.Body)
	if err != nil {
		http.Error(w, "failed to build upstream request", http.StatusBadRequest)
		return
	}
	if ct := r.Header.Get("Content-Type"); ct != "" {
		upReq.Header.Set("Content-Type", ct)
	}
	if acc := r.Header.Get("Accept"); acc != "" {
		upReq.Header.Set("Accept", acc)
	}
	if auth := r.Header.Get("Authorization"); auth != "" {
		upReq.Header.Set("Authorization", auth)
	}
	resp, err := magpieHTTPClient.Do(upReq)
	if err != nil {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.WriteHeader(http.StatusBadGateway)
		_ = json.NewEncoder(w).Encode(map[string]any{
			"error": map[string]string{
				"message": fmt.Sprintf("无法连接本地 Magpie (%s): %s", parsed.Host, err.Error()),
			},
		})
		return
	}
	defer resp.Body.Close()
	if ct := resp.Header.Get("Content-Type"); ct != "" {
		w.Header().Set("Content-Type", ct)
	} else {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
	}
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(resp.StatusCode)
	if flusher, ok := w.(http.Flusher); ok && strings.Contains(strings.ToLower(resp.Header.Get("Content-Type")), "text/event-stream") {
		buf := make([]byte, 4096)
		for {
			n, readErr := resp.Body.Read(buf)
			if n > 0 {
				if _, writeErr := w.Write(buf[:n]); writeErr != nil {
					break
				}
				flusher.Flush()
			}
			if readErr != nil {
				break
			}
		}
		return
	}
	_, _ = io.Copy(w, resp.Body)
}

func buildHandler(tracker *lifecycleTracker) http.Handler {
	sub, err := fs.Sub(embeddedDist, "dist")
	if err != nil {
		panic(err)
	}
	indexBytes, err := fs.ReadFile(sub, "index.html")
	if err != nil {
		panic(err)
	}
	// Inject SSE keepalive hook into served index.html so the server stays alive
	// as long as any FlowPic Studio window is open and exits cleanly when closed.
	patchedIndex := bytes.Replace(indexBytes, []byte("</body>"), []byte(heartbeatScript+"</body>"), 1)
	fileServer := http.FileServer(http.FS(sub))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, magpieProxy) {
			handleMagpieProxy(w, r)
			return
		}
		switch r.URL.Path {
		case healthPath:
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Header().Set("Cache-Control", "no-store")
			_, _ = w.Write([]byte(healthToken))
			return

		case ssePath:
			w.Header().Set("Content-Type", "text/event-stream")
			w.Header().Set("Cache-Control", "no-cache")
			w.Header().Set("Connection", "keep-alive")
			flusher, ok := w.(http.Flusher)
			tracker.onConnect()
			defer tracker.onDisconnect()
			_, _ = w.Write([]byte("event: connected\ndata: ok\n\n"))
			if ok {
				flusher.Flush()
			}
			ticker := time.NewTicker(15 * time.Second)
			defer ticker.Stop()
			for {
				select {
				case <-r.Context().Done():
					return
				case <-ticker.C:
					_, _ = w.Write([]byte(": keepalive\n\n"))
					if ok {
						flusher.Flush()
					}
				}
			}
		}

		cleanPath := strings.TrimPrefix(filepath.ToSlash(filepath.Clean(r.URL.Path)), "/")
		if cleanPath == "" || cleanPath == "." || cleanPath == "index.html" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-cache")
			_, _ = w.Write(patchedIndex)
			return
		}

		if f, err := sub.Open(cleanPath); err == nil {
			stat, statErr := f.Stat()
			_ = f.Close()
			if statErr == nil && !stat.IsDir() {
				if ext := strings.ToLower(filepath.Ext(cleanPath)); ext == ".js" || ext == ".mjs" {
					w.Header().Set("Content-Type", "application/javascript; charset=utf-8")
				} else if ext == ".css" {
					w.Header().Set("Content-Type", "text/css; charset=utf-8")
				}
				fileServer.ServeHTTP(w, r)
				return
			}
		}

		// SPA fallback
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		_, _ = w.Write(patchedIndex)
	})
}

func main() {
	registerSafeMimeTypes()
	browser := findChromiumBrowser()

	// Single-instance reuse: if already serving on defaultPort, open window and exit
	if isExistingInstance(defaultPort) {
		url := fmt.Sprintf("http://127.0.0.1:%d", defaultPort)
		launchAppWindow(browser, url)
		return
	}

	// Prefer stable port so IndexedDB origin stays consistent across launches
	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", defaultPort))
	if err != nil {
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return
		}
	}
	addr := ln.Addr().(*net.TCPAddr)
	url := fmt.Sprintf("http://127.0.0.1:%d", addr.Port)

	tracker := newLifecycleTracker()
	srv := &http.Server{
		Handler:           buildHandler(tracker),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		_ = srv.Serve(ln)
	}()

	launchAppWindow(browser, url)

	// Watchdog: stay alive as long as any window is connected via SSE,
	// and exit gracefully 4s after the last window is closed.
	watch := time.NewTicker(1 * time.Second)
	defer watch.Stop()
	for range watch.C {
		if tracker.shouldExit() {
			ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
			_ = srv.Shutdown(ctx)
			cancel()
			return
		}
	}
}
