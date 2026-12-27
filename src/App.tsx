import React, { useEffect, useRef, useState } from 'react';
import { TopBar } from './components/TopBar';
import { EditToolbar } from './components/EditToolbar';
import { Stage } from './components/Stage';
import { SceneDock } from './components/SceneDock';
import { Inspector } from './components/Inspector';
import { AIStudioModal } from './components/AIStudioModal';
import { ProjectsDrawer } from './components/ProjectsDrawer';
import { useFlowStore } from './store/useFlowStore';

export default function App() {
  const {
    mode,
    selectedType,
    selectedId,
    selectedNodeIds,
    connectMode,
    toast,
    nextScene,
    prevScene,
    togglePlay,
    toggleConnectMode,
    deleteNode,
    deleteSelectedNodes,
    deleteEdge,
    notify,
  } = useFlowStore();

  const [aiOpen, setAiOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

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

      if (e.key === 'ArrowRight') nextScene();
      else if (e.key === 'ArrowLeft') prevScene();
      else if (e.key === ' ') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'Escape') {
        if (connectMode) toggleConnectMode();
        setAiOpen(false);
        setProjectsOpen(false);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && mode === 'edit') {
        if (selectedNodeIds.length > 1) deleteSelectedNodes();
        else if (selectedType === 'node' && selectedId) deleteNode(selectedId);
        else if (selectedType === 'edge' && selectedId) deleteEdge(selectedId);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, selectedType, selectedId, selectedNodeIds, connectMode, nextScene, prevScene, togglePlay, toggleConnectMode, deleteNode, deleteSelectedNodes, deleteEdge, notify]);

  return (
    <div className="w-full h-full flex flex-col dot-grid-bg overflow-hidden">
      <TopBar
        onOpenAI={() => setAiOpen(true)}
        onOpenProjects={() => setProjectsOpen(true)}
        stageRef={stageRef}
      />

      <main className="relative flex-1 flex overflow-hidden">
        <EditToolbar />
        <Stage stageRef={stageRef} />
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
