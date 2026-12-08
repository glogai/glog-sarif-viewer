import React, { useEffect, useRef, useState } from 'react';
import { usePanelRef, type PanelSize } from 'react-resizable-panels';
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from '@/components/ui/resizable';
import { useSidebar } from '@/components/ui/sidebar';
import { DETAIL_PANEL, LIST_PANEL, LIST_SIZE, readListSize, saveListSize } from '@/lib/splitLayoutStorage';

const percent = (size: number) => `${size}%`;

// Findings list on the left, detail on the right, with a draggable (and arrow-key) divider.
// The header's panel button collapses the list. The list opens at the width it last had; a
// collapse is not kept, so every visit starts with the list open.
const SplitLayout: React.FC<{ list: React.ReactNode; children: React.ReactNode }> = ({ list, children }) => {
  const { collapsed, setCollapsed } = useSidebar();
  const listPanel = usePanelRef();
  const [listSize] = useState(readListSize);
  const followed = useRef(collapsed);

  // Follow the header button, acting only when its state changes, so a collapse made by dragging
  // (reported below) is not undone here. (Comparing values, not skipping the first run, also
  // holds when React runs effects twice.)
  useEffect(() => {
    if (followed.current === collapsed) return;
    followed.current = collapsed;
    const panel = listPanel.current;
    if (!panel) return;
    if (collapsed && !panel.isCollapsed()) panel.collapse();
    if (!collapsed && panel.isCollapsed()) panel.expand();
  }, [collapsed, listPanel]);

  // Report drags across the collapse point to the header button, and keep an open list's width.
  const onListResize = (size: PanelSize, _id: string | number | undefined, previous: PanelSize | undefined) => {
    const closed = size.asPercentage === 0;
    if (previous && closed !== (previous.asPercentage === 0)) {
      followed.current = closed;
      setCollapsed(closed);
    }
  };

  return (
    <ResizablePanelGroup
      id="workspace"
      defaultLayout={{ [LIST_PANEL]: listSize, [DETAIL_PANEL]: 100 - listSize }}
      onLayoutChanged={layout => saveListSize(layout[LIST_PANEL])}
      className="min-h-0 flex-1"
    >
      <ResizablePanel
        id={LIST_PANEL}
        panelRef={listPanel}
        defaultSize={percent(listSize)}
        minSize={percent(LIST_SIZE.min)}
        maxSize={percent(LIST_SIZE.max)}
        collapsible
        collapsedSize="0%"
        onResize={onListResize}
      >
        {/* Not rendered while collapsed, so its controls leave the tab order. */}
        {!collapsed && list}
      </ResizablePanel>
      <ResizableHandle withHandle aria-label="Resize findings list" />
      <ResizablePanel id={DETAIL_PANEL} minSize="40%">
        {children}
      </ResizablePanel>
    </ResizablePanelGroup>
  );
};

export default SplitLayout;
