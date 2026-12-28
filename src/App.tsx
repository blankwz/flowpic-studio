import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { EditToolbar } from './components/EditToolbar';
import { Stage } from './components/Stage';
import { SceneDock } from './components/SceneDock';
import { Inspector } from './components/Inspector';
import { AIStudioModal } from './components/AIStudioModal';
import { ProjectsDrawer } from './components/ProjectsDrawer';
import { ShortcutsModal } from './components/ShortcutsModal';
import { CommandPalette } from './components/CommandPalette';
import { HomeView } from './components/HomeView';
import { useFlowStore } from './store/useFlowStore';
import { compressImageFile } from './engine/imageCompress';
import type { NodeType } from './schema/flowpic';

const DIGIT_TO_NODE_TYPE: Record<string, NodeType> = {
  '1': 'card',
  '2': 'decision',
  '3': 'database',
  '4': 'pill',
  '5': 'text',
  '6': 'note',
  '7': 'image',
  '8': 'group',
  '9': 'grid-group',
  '0': 'subcanvas',
};

export default function App() {
  const {
    view,
    doc,
    mode,
    navPath,
    selectedType,
    selectedId,
    selectedNodeIds,
    connectMode,
    spotlightBrush,
    zenMode,
    toast,
    nextScene,
    prevScene,
    togglePlay,
    setActiveTool,
    resetViewport,
    fitViewportToNodes,
    toggleZenMode,
    copyNodeStyle,
    pasteNodeStyle,
    toggleLockSelectedNodes,
    wrapSelectedInGroup,
    nudgeSelectedNodes,
    spawnConnectedNode,
    navigateConnectedNode,
    toggleConnectMode,
    toggleSpotlightBrush,
    addNode,
    addImageNode,
    exitSubCanvas,
    deleteNode,
    deleteSelectedNodes,
    deleteEdge,
    copySelectedNodes,
    cutSelectedNodes,
    pasteClipboardNodes,
    selectAllNodes,
    undoDoc,
    redoDoc,
    hydrateFromIDB,
    notify,
  } = useFlowStore();

  const [aiOpen, setAiOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [spacePanActive, setSpacePanActive] = useState(false);
  const [isNudging, setIsNudging] = useState(false);
  const nudgeTimerRef = useRef<number | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void hydrateFromIDB();
  }, [hydrateFromIDB]);

  // Global Ctrl+V: screenshot image paste OR cross-canvas internal node paste
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (view !== 'studio') return;
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of items) {
          if (item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (!file) continue;
            compressImageFile(file).then((url) => addImageNode(url, '粘贴截图')).catch(() => notify('读取剪贴板图片失败'));
            e.preventDefault();
            return;
          }
        }
      }
      if (mode === 'edit' && pasteClipboardNodes()) {
        e.preventDefault();
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [view, addImageNode, mode, pasteClipboardNodes, notify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (view !== 'studio') return;
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }

      const anyModalOpen = aiOpen || projectsOpen || shortcutsOpen || paletteOpen;
      if (anyModalOpen) {
        if (e.key === 'Escape') {
          setAiOpen(false);
          setProjectsOpen(false);
          setShortcutsOpen(false);
          setPaletteOpen(false);
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redoDoc();
        else undoDoc();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redoDoc();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        resetViewport();
        notify('已重置画布缩放 (100%)');
        return;
      }

      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'z' && mode === 'edit') {
        e.preventDefault();
        toggleZenMode();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && mode === 'edit') {
        const k = e.key.toLowerCase();
        if (e.altKey && k === 'c') {
          e.preventDefault();
          copyNodeStyle();
          return;
        }
        if (e.altKey && k === 'v') {
          e.preventDefault();
          pasteNodeStyle();
          return;
        }
        if (e.shiftKey && k === 'l') {
          e.preventDefault();
          toggleLockSelectedNodes();
          return;
        }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const dir = e.key === 'ArrowRight' ? 'right' : e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowUp' ? 'up' : 'down';
          spawnConnectedNode(dir);
          return;
        }
        if (k === 'c') {
          const hasTextSelection = Boolean(window.getSelection()?.toString());
          if (!hasTextSelection) {
            e.preventDefault();
            copySelectedNodes();
          }
          return;
        }
        if (k === 'x') {
          e.preventDefault();
          cutSelectedNodes();
          return;
        }
        if (k === 'a') {
          e.preventDefault();
          selectAllNodes();
          return;
        }
        if (k === 'g') {
          e.preventDefault();
          wrapSelectedInGroup();
          return;
        }
      }

      if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === '!' || e.code === 'Digit1') {
          e.preventDefault();
          fitViewportToNodes(false);
          return;
        }
        if (e.key === '@' || e.code === 'Digit2') {
          e.preventDefault();
          fitViewportToNodes(true);
          return;
        }
      }

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      // Alt+Arrow: topological graph walk if a node is selected, otherwise Alt+Left exits nested sub-canvas
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const hasNodeSelected = selectedNodeIds.length > 0 || (selectedType === 'node' && Boolean(selectedId));
        if (mode === 'edit' && hasNodeSelected) {
          e.preventDefault();
          const dir = e.key === 'ArrowRight' ? 'right' : e.key === 'ArrowLeft' ? 'left' : e.key === 'ArrowUp' ? 'up' : 'down';
          navigateConnectedNode(dir);
          return;
        }
        if (e.key === 'ArrowLeft' && navPath.length > 0) {
          e.preventDefault();
          exitSubCanvas();
          return;
        }
      }

      if (e.key === ' ') {
        e.preventDefault();
        if (mode === 'edit') {
          setSpacePanActive(true);
        } else {
          togglePlay();
        }
        return;
      }

      const low = e.key.toLowerCase();
      if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (low === 'h') {
          setActiveTool('hand');
          notify('已切换为抓手拖动模式（按 V 切回选择）');
          return;
        }
        if (low === 'v') {
          setActiveTool('select');
          notify('已切回选择指针');
          return;
        }
        if (low === 'f') {
          if (mode === 'present') {
            if (!document.fullscreenElement) {
              void document.documentElement.requestFullscreen().catch(() => {});
            } else {
              void document.exitFullscreen().catch(() => {});
            }
          } else {
            resetViewport();
            notify('已重置画布视角');
          }
          return;
        }
        if (low === 'c' && mode === 'edit') {
          toggleConnectMode();
          return;
        }
      }

      // 1-9 / 0 quick insert in Edit mode
      if (mode === 'edit' && !e.ctrlKey && !e.metaKey && !e.altKey && DIGIT_TO_NODE_TYPE[e.key]) {
        e.preventDefault();
        addNode(DIGIT_TO_NODE_TYPE[e.key]);
        return;
      }

      const isArrowKey = e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown';
      const hasNodeSelected = selectedNodeIds.length > 0 || (selectedType === 'node' && Boolean(selectedId));
      if (isArrowKey && mode === 'edit' && hasNodeSelected && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const step = e.shiftKey ? 8 : 1;
        const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
        const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
        nudgeSelectedNodes(dx, dy);
        setIsNudging(true);
        if (nudgeTimerRef.current) window.clearTimeout(nudgeTimerRef.current);
        nudgeTimerRef.current = window.setTimeout(() => setIsNudging(false), 240);
        return;
      }

      const scenesEnabled = doc.enableScenes !== false;
      if (e.key === 'ArrowRight' && scenesEnabled) nextScene();
      else if (e.key === 'ArrowLeft' && scenesEnabled) prevScene();
      else if (e.key === 'Escape') {
        if (zenMode) toggleZenMode();
        else if (spotlightBrush) toggleSpotlightBrush();
        else if (connectMode) toggleConnectMode();
        else if (aiOpen || projectsOpen || shortcutsOpen || paletteOpen) {
          setAiOpen(false);
          setProjectsOpen(false);
          setShortcutsOpen(false);
          setPaletteOpen(false);
        } else if (navPath.length > 0) {
          exitSubCanvas();
        }
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && mode === 'edit') {
        if (selectedNodeIds.length > 1) deleteSelectedNodes();
        else if (selectedType === 'node' && selectedId) deleteNode(selectedId);
        else if (selectedType === 'edge' && selectedId) deleteEdge(selectedId);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setSpacePanActive(false);
    };

    const onBlur = () => {
      setSpacePanActive(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [
    view,
    doc.enableScenes,
    mode,
    navPath.length,
    selectedType,
    selectedId,
    selectedNodeIds,
    connectMode,
    spotlightBrush,
    zenMode,
    aiOpen,
    projectsOpen,
    shortcutsOpen,
    paletteOpen,
    nextScene,
    prevScene,
    togglePlay,
    setActiveTool,
    resetViewport,
    fitViewportToNodes,
    toggleZenMode,
    copyNodeStyle,
    pasteNodeStyle,
    toggleLockSelectedNodes,
    wrapSelectedInGroup,
    nudgeSelectedNodes,
    spawnConnectedNode,
    navigateConnectedNode,
    toggleConnectMode,
    toggleSpotlightBrush,
    addNode,
    exitSubCanvas,
    deleteNode,
    deleteSelectedNodes,
    deleteEdge,
    copySelectedNodes,
    cutSelectedNodes,
    selectAllNodes,
    undoDoc,
    redoDoc,
    notify,
  ]);

  if (view === 'home') {
    return (
      <div className="w-full h-full bg-[#09090b] overflow-hidden">
        <HomeView />
        {toast && (
          <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 rounded-full border border-white/15 bg-[#18181b]/95 px-4 py-1.5 text-xs text-white shadow-xl backdrop-blur-md">
            {toast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-[#09090b] overflow-hidden">
      <TopBar
        onOpenAI={() => setAiOpen(true)}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenPalette={() => setPaletteOpen(true)}
        stageRef={stageRef}
      />

      <main className="relative flex-1 flex overflow-hidden">
        <EditToolbar />
        <Stage stageRef={stageRef} spacePanActive={spacePanActive} isNudging={isNudging} />
        <SceneDock />
        <Inspector />
      </main>

      <ProjectsDrawer open={projectsOpen} onClose={() => setProjectsOpen(false)} />
      <AIStudioModal open={aiOpen} onClose={() => setAiOpen(false)} />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenProjects={() => setProjectsOpen(true)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        stageRef={stageRef}
      />

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 rounded-full border border-white/15 bg-[#18181b]/95 px-4 py-1.5 text-xs text-white shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
