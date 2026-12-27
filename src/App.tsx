import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { EditToolbar } from './components/EditToolbar';
import { Stage } from './components/Stage';
import { SceneDock } from './components/SceneDock';
import { Inspector } from './components/Inspector';
import { AIStudioModal } from './components/AIStudioModal';
import { ProjectsDrawer } from './components/ProjectsDrawer';
import { useFlowStore } from './store/useFlowStore';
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
    mode,
    navPath,
    selectedType,
    selectedId,
    selectedNodeIds,
    connectMode,
    toast,
    nextScene,
    prevScene,
    togglePlay,
    setActiveTool,
    resetViewport,
    toggleConnectMode,
    addNode,
    addImageNode,
    exitSubCanvas,
    deleteNode,
    deleteSelectedNodes,
    deleteEdge,
    notify,
  } = useFlowStore();

  const [aiOpen, setAiOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [spacePanActive, setSpacePanActive] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Global Ctrl+V screenshot paste -> instant Image Node!
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') {
              addImageNode(reader.result, '粘贴截图');
            }
          };
          reader.readAsDataURL(file);
          e.preventDefault();
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addImageNode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          useFlowStore.temporal.getState().redo();
          notify('已重做');
        } else {
          useFlowStore.temporal.getState().undo();
          notify('已撤销');
        }
        return;
      }

      // Alt+Left exits nested sub-canvas
      if (e.altKey && e.key === 'ArrowLeft' && navPath.length > 0) {
        e.preventDefault();
        exitSubCanvas();
        return;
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
        resetViewport();
        notify('已重置画布视角');
        return;
      }
      if (low === 'c' && mode === 'edit') {
        toggleConnectMode();
        return;
      }

      // 1-9 / 0 quick insert in Edit mode
      if (mode === 'edit' && !e.ctrlKey && !e.metaKey && !e.altKey && DIGIT_TO_NODE_TYPE[e.key]) {
        e.preventDefault();
        addNode(DIGIT_TO_NODE_TYPE[e.key]);
        return;
      }

      if (e.key === 'ArrowRight') nextScene();
      else if (e.key === 'ArrowLeft') prevScene();
      else if (e.key === 'Escape') {
        if (connectMode) toggleConnectMode();
        else if (aiOpen || projectsOpen) {
          setAiOpen(false);
          setProjectsOpen(false);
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

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    mode,
    navPath.length,
    selectedType,
    selectedId,
    selectedNodeIds,
    connectMode,
    aiOpen,
    projectsOpen,
    nextScene,
    prevScene,
    togglePlay,
    setActiveTool,
    resetViewport,
    toggleConnectMode,
    addNode,
    exitSubCanvas,
    deleteNode,
    deleteSelectedNodes,
    deleteEdge,
    notify,
  ]);

  return (
    <div className="w-full h-full flex flex-col bg-[#09090b] overflow-hidden">
      <TopBar
        onOpenAI={() => setAiOpen(true)}
        onOpenProjects={() => setProjectsOpen(true)}
        stageRef={stageRef}
      />

      <main className="relative flex-1 flex overflow-hidden">
        <EditToolbar />
        <Stage stageRef={stageRef} spacePanActive={spacePanActive} />
        <SceneDock />
        <Inspector />
      </main>

      <ProjectsDrawer open={projectsOpen} onClose={() => setProjectsOpen(false)} />
      <AIStudioModal open={aiOpen} onClose={() => setAiOpen(false)} />

      {toast && (
        <div className="fixed top-14 left-1/2 -translate-x-1/2 z-50 rounded-full border border-white/15 bg-[#18181b]/95 px-4 py-1.5 text-xs text-white shadow-xl backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
