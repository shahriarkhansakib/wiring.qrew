"use client";

import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import type { RefObject } from "react";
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

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="State actions"
      className="qrew-context-menu"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {isRenaming ? (
        <form onSubmit={onSaveRename} className="qrew-context-form">
          <label className="qrew-context-label" htmlFor="rename-state-label">
            Rename state
          </label>
          <input
            id="rename-state-label"
            autoFocus
            value={renameValue}
            onChange={(event) => onRenameValueChange(event.target.value)}
            className="qrew-context-input"
          />
          <div className="qrew-context-actions">
            <button type="button" onClick={onCancelRename} className="qrew-context-btn">
              Cancel
            </button>
            <button type="submit" disabled={!renameValue.trim()} className="qrew-context-btn-primary">
              <Check size={11} /> Save
            </button>
          </div>
        </form>
      ) : (
        <>
          <button type="button" role="menuitem" onClick={onStartRename} className="qrew-context-item">
            <Pencil size={12} /> Rename state
          </button>
          <div className="qrew-context-divider" />
          <p className="qrew-context-section">State type</p>
          {(["initial", "intermediate", "final"] as const).map((type) => (
            <button
              key={type}
              type="button"
              role="menuitemradio"
              aria-checked={node?.data.type === type}
              onClick={() => onUpdateType(type)}
              className="qrew-context-item qrew-context-item-between"
            >
              <span>{type}</span>
              {node?.data.type === type && <Check size={12} />}
            </button>
          ))}
          <div className="qrew-context-divider" />
          <button
            type="button"
            role="menuitem"
            onClick={() => onDeleteNode(menu.nodeId)}
            className="qrew-context-item qrew-context-item-danger"
          >
            <Trash2 size={12} /> Delete node
          </button>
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
  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Connection actions"
      className="qrew-context-menu"
      style={{ left: menu.x, top: menu.y }}
      onContextMenu={(event) => event.preventDefault()}
    >
      {isRenaming ? (
        <form onSubmit={onSaveRename} className="qrew-context-form">
          <label className="qrew-context-label" htmlFor="rename-edge-label">
            Edit line name
          </label>
          <input
            id="rename-edge-label"
            autoFocus
            value={renameValue}
            onChange={(event) => onRenameValueChange(event.target.value)}
            className="qrew-context-input"
          />
          <div className="qrew-context-actions">
            <button type="button" onClick={onCancelRename} className="qrew-context-btn">
              Cancel
            </button>
            <button type="submit" disabled={!renameValue.trim()} className="qrew-context-btn-primary">
              <Check size={11} /> Save
            </button>
          </div>
        </form>
      ) : (
        <>
          <button type="button" role="menuitem" onClick={onStartRename} className="qrew-context-item">
            <Pencil size={12} /> Edit Line Name
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => onInsertNode(menu.edgeId)}
            className="qrew-context-item"
          >
            <Plus size={12} /> Add a State
          </button>
          <div className="qrew-context-divider" />
          <button
            type="button"
            role="menuitem"
            onClick={() => onDeleteEdge(menu.edgeId)}
            className="qrew-context-item qrew-context-item-danger"
          >
            <Trash2 size={12} /> Delete Line
          </button>
        </>
      )}
    </div>
  );
}
