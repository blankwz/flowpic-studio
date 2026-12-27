package main

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

//go:embed all:dist
var embeddedDist embed.FS

const (
	defaultPort = 17389
	healthPath  = "/__flowpic_health"
	healthToken = "flowpic-studio-ok"
)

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

func launchAppWindow(browser, url string) *exec.Cmd {
	if browser != "" {
		cmd := exec.Command(
			browser,
			"--app="+url,
			"--window-size=1440,900",
			"--user-data-dir="+getProfileDir(),
			"--no-first-run",
			"--no-default-browser-check",
			"--disable-features=Translate",
		)
		if err := cmd.Start(); err == nil {
			return cmd
		}
	}
	// Fallback to OS default browser
	_ = exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	return nil
}

func buildHandler() http.Handler {
	sub, err := fs.Sub(embeddedDist, "dist")
	if err != nil {
		panic(err)
	}
	fileServer := http.FileServer(http.FS(sub))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == healthPath {
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			_, _ = w.Write([]byte(healthToken))
			return
		}

		cleanPath := strings.TrimPrefix(filepath.ToSlash(filepath.Clean(r.URL.Path)), "/")
		if cleanPath == "" || cleanPath == "." {
			fileServer.ServeHTTP(w, r)
			return
		}
		if f, err := sub.Open(cleanPath); err == nil {
			_ = f.Close()
			fileServer.ServeHTTP(w, r)
			return
		}

		// SPA fallback to index.html
		r2 := r.Clone(r.Context())
		r2.URL.Path = "/"
		fileServer.ServeHTTP(w, r2)
	})
}

func main() {
	browser := findChromiumBrowser()

	// Single-instance reuse: if already serving on defaultPort, open window and exit
	if isExistingInstance(defaultPort) {
		url := fmt.Sprintf("http://127.0.0.1:%d", defaultPort)
		_ = launchAppWindow(browser, url)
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

	srv := &http.Server{
		Handler:           buildHandler(),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		_ = srv.Serve(ln)
	}()

	cmd := launchAppWindow(browser, url)
	if cmd != nil {
		// Wait until the user closes the standalone FlowPic Studio window, then exit cleanly
		_ = cmd.Wait()
		ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		_ = srv.Shutdown(ctx)
		return
	}

	// If fallback default browser was used, keep server alive
	select {}
}
