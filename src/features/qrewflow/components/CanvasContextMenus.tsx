"use client";

import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useLayoutEffect, type RefObject } from "react";
import { Button, Input } from "@/components/ui";
import type { StateFlowNode, StateType } from "@/features/qrewflow/types/workflow";

export interface NodeContextMenuState {
  nodeId: string;
  x: number;
  y: number;
}

export interface EdgeContextMenuState {
  edgeId: string;
  x: number;
  y: number;
}

interface NodeContextMenuProps {
  menu: NodeContextMenuState;
  menuRef: RefObject<HTMLDivElement | null>;
  nodes: StateFlowNode[];
  isRenaming: boolean;
  renameValue: string;
  onRenameValueChange: (value: string) => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onSaveRename: (event: React.FormEvent) => void;
  onUpdateType: (type: StateType) => void;
  onDeleteNode: (nodeId: string) => void;
}

export function NodeContextMenu({
  menu,
  menuRef,
  nodes,
  isRenaming,
  renameValue,
  onRenameValueChange,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onUpdateType,
  onDeleteNode,
}: NodeContextMenuProps) {
  const node = nodes.find((item) => item.id === menu.nodeId);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    el.style.setProperty("--menu-x", `${menu.x}px`);
    el.style.setProperty("--menu-y", `${menu.y}px`);
  }, [menu.x, menu.y, menuRef]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="State actions"
      className="qrew-context-menu"
      onContextMenu={(event) => event.preventDefault()}
    >
      {isRenaming ? (
        <form onSubmit={onSaveRename} className="qrew-context-form">
          <label className="qrew-context-label" htmlFor="rename-state-label">
            Rename state
          </label>
          <Input
            id="rename-state-label"
            autoFocus
            value={renameValue}
            onChange={(event) => onRenameValueChange(event.target.value)}
            className="qrew-context-input"
          />
          <div className="qrew-context-actions">
            <Button type="button" variant="ghost" size="sm" onClick={onCancelRename}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!renameValue.trim()}>
              <Check size={11} /> Save
            </Button>
          </div>
        </form>
      ) : (
        <>
          <Button type="button" variant="ghost" size="sm" role="menuitem" onClick={onStartRename} className="qrew-context-item">
            <Pencil size={12} /> Rename state
          </Button>
          <div className="qrew-context-divider" />
          <p className="qrew-context-section">State type</p>
          {(["initial", "intermediate", "final"] as const).map((type) => (
            <Button
              key={type}
              type="button"
              variant="ghost"
              size="sm"
              role="menuitemradio"
              aria-checked={node?.data.type === type}
              onClick={() => onUpdateType(type)}
              className="qrew-context-item qrew-context-item-between"
            >
              <span>{type}</span>
              {node?.data.type === type && <Check size={12} />}
            </Button>
          ))}
          <div className="qrew-context-divider" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            role="menuitem"
            onClick={() => onDeleteNode(menu.nodeId)}
            className="qrew-context-item qrew-context-item-danger"
          >
            <Trash2 size={12} /> Delete node
          </Button>
        </>
      )}
    </div>
  );
}

interface EdgeContextMenuProps {
  menu: EdgeContextMenuState;
  menuRef: RefObject<HTMLDivElement | null>;
  isRenaming: boolean;
  renameValue: string;
  onRenameValueChange: (value: string) => void;
  onStartRename: () => void;
  onCancelRename: () => void;
  onSaveRename: (event: React.FormEvent) => void;
  onInsertNode: (edgeId: string) => void;
  onDeleteEdge: (edgeId: string) => void;
}

export function EdgeContextMenu({
  menu,
  menuRef,
  isRenaming,
  renameValue,
  onRenameValueChange,
  onStartRename,
  onCancelRename,
  onSaveRename,
  onInsertNode,
  onDeleteEdge,
}: EdgeContextMenuProps) {
  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    el.style.setProperty("--menu-x", `${menu.x}px`);
    el.style.setProperty("--menu-y", `${menu.y}px`);
  }, [menu.x, menu.y, menuRef]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Connection actions"
      className="qrew-context-menu"
      onContextMenu={(event) => event.preventDefault()}
    >
      {isRenaming ? (
        <form onSubmit={onSaveRename} className="qrew-context-form">
          <label className="qrew-context-label" htmlFor="rename-edge-label">
            Edit line name
          </label>
          <Input
            id="rename-edge-label"
            autoFocus
            value={renameValue}
            onChange={(event) => onRenameValueChange(event.target.value)}
            className="qrew-context-input"
          />
          <div className="qrew-context-actions">
            <Button type="button" variant="ghost" size="sm" onClick={onCancelRename}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!renameValue.trim()}>
              <Check size={11} /> Save
            </Button>
          </div>
        </form>
      ) : (
        <>
          <Button type="button" variant="ghost" size="sm" role="menuitem" onClick={onStartRename} className="qrew-context-item">
            <Pencil size={12} /> Edit Line Name
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            role="menuitem"
            onClick={() => onInsertNode(menu.edgeId)}
            className="qrew-context-item"
          >
            <Plus size={12} /> Add a State
          </Button>
          <div className="qrew-context-divider" />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            role="menuitem"
            onClick={() => onDeleteEdge(menu.edgeId)}
            className="qrew-context-item qrew-context-item-danger"
          >
            <Trash2 size={12} /> Delete Line
          </Button>
        </>
      )}
    </div>
  );
}
