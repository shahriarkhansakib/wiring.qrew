"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Input } from "@/components/ui";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  FileJson2,
  Folder,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Workflow,
} from "lucide-react";
import type { WorkflowFile, WorkflowFolder } from "@/features/qrewflow/types/workflow";
import styles from "./FileExplorer.module.css";

interface FileExplorerProps {
  folders: WorkflowFolder[];
  workflows: WorkflowFile[];
  activeWorkflowId: string;
  onSelectWorkflow: (id: string) => void;
  onCreateFolder: (name: string, parentId: string | null) => void;
  onCreateWorkflow: (name: string, folderId: string) => void;
  onRenameFolder: (id: string, name: string) => void;
  onDeleteFolder: (id: string) => void;
  onRenameWorkflow: (id: string, name: string) => void;
  onDuplicateWorkflow: (id: string) => void;
  onDeleteWorkflow: (id: string) => void;
}

export default function FileExplorer({
  folders,
  workflows,
  activeWorkflowId,
  onSelectWorkflow,
  onCreateFolder,
  onCreateWorkflow,
  onRenameFolder,
  onDeleteFolder,
  onRenameWorkflow,
  onDuplicateWorkflow,
  onDeleteWorkflow,
}: FileExplorerProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(folders.map((folder) => folder.id)),
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleWorkflowIds = useMemo(
    () =>
      new Set(
        workflows
          .filter((workflow) => workflow.name.toLowerCase().includes(normalizedQuery))
          .map((workflow) => workflow.id),
      ),
    [normalizedQuery, workflows],
  );
  const visibleFolderIds = useMemo(() => {
    if (!normalizedQuery) return new Set(folders.map((folder) => folder.id));
    const visible = new Set<string>();
    folders.forEach((folder) => {
      if (folder.name.toLowerCase().includes(normalizedQuery)) visible.add(folder.id);
      if (
        workflows.some(
          (workflow) => workflow.folderId === folder.id && visibleWorkflowIds.has(workflow.id),
        )
      ) {
        visible.add(folder.id);
        let parent = folders.find((item) => item.id === folder.parentId);
        while (parent) {
          visible.add(parent.id);
          parent = folders.find((item) => item.id === parent?.parentId);
        }
      }
    });
    return visible;
  }, [folders, normalizedQuery, visibleWorkflowIds, workflows]);

  const askName = (label: string, current = "") => {
    const value = window.prompt(label, current)?.trim();
    return value || null;
  };

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const toggleFolder = (id: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderFolder = (folder: WorkflowFolder, depth = 0) => {
    if (!visibleFolderIds.has(folder.id)) return null;
    const children = folders.filter((item) => item.parentId === folder.id);
    const folderWorkflows = workflows.filter(
      (workflow) => workflow.folderId === folder.id && visibleWorkflowIds.has(workflow.id),
    );
    const isExpanded = normalizedQuery.length > 0 || expanded.has(folder.id);
    const FolderIcon = isExpanded ? FolderOpen : Folder;

    return (
      <div key={folder.id}>
        <div
          className={styles.treeRow}
          style={{ "--local-pl": `${depth * 14 + 4}px` }}
        >
          <Button
            variant="ghost"
            size="sm"
            type="button"
            className={styles.treeButton}
            onClick={() => toggleFolder(folder.id)}
          >
            {isExpanded ? (
              <ChevronDown size={13} className={styles.chevronIcon} />
            ) : (
              <ChevronRight size={13} className={styles.chevronIcon} />
            )}
            <FolderIcon size={14} className={styles.folderIcon} />
            <span className={styles.folderName}>{folder.name}</span>
          </Button>
          <div className={styles.rowActions}>
            <Button
              variant="ghost" size="sm" iconOnly type="button"
              title="Create folder inside" aria-label="Create folder inside"
              className={`${styles.rowAction} ${styles.rowActionAccent}`}
              onClick={() => {
                const name = askName("New folder name");
                if (name) onCreateFolder(name, folder.id);
              }}
            >
              <Plus size={12} />
            </Button>
            <Button
              variant="ghost" size="sm" iconOnly type="button"
              title="Create workflow in folder" aria-label="Create workflow in folder"
              className={`${styles.rowAction} ${styles.rowActionAccent}`}
              onClick={() => {
                const name = askName("New workflow name");
                if (name) onCreateWorkflow(name, folder.id);
              }}
            >
              <FileJson2 size={12} />
            </Button>
            <Button
              variant="ghost" size="sm" iconOnly type="button"
              title="Folder actions" aria-label="Folder actions"
              className={styles.rowAction}
              onClick={() => {
                const action = window.prompt("Folder action: rename or delete", "rename");
                if (action?.toLowerCase() === "rename") {
                  const name = askName("Rename folder", folder.name);
                  if (name) onRenameFolder(folder.id, name);
                } else if (action?.toLowerCase() === "delete") {
                  onDeleteFolder(folder.id);
                }
              }}
            >
              <MoreHorizontal size={13} />
            </Button>
          </div>
        </div>
        {isExpanded && (
          <div>
            {folderWorkflows.map((workflow) => {
              const isActive = activeWorkflowId === workflow.id;
              return (
                <div
                  key={workflow.id}
                  className={`${styles.treeRow} ${isActive ? styles.treeRowActive : ""}`}
                  style={{ "--local-pl": `${(depth + 1) * 14 + 17}px` }}
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    className={styles.treeButton}
                    onClick={() => {
                      onSelectWorkflow(workflow.id);
                      setOpen(false);
                    }}
                  >
                    <FileJson2
                      size={13}
                      className={isActive ? styles.fileIconActive : styles.fileIcon}
                    />
                    <span className={styles.fileName}>{workflow.name}</span>
                    {workflow.published && <span className={styles.publishedDot} />}
                  </Button>
                  <div className={styles.rowActions}>
                    <Button
                      variant="ghost" size="sm" iconOnly type="button"
                      title="Rename workflow" aria-label={`Rename ${workflow.name}`}
                      className={`${styles.rowAction} ${styles.rowActionAccent}`}
                      onClick={() => {
                        const name = askName("Rename workflow", workflow.name);
                        if (name) onRenameWorkflow(workflow.id, name);
                      }}
                    >
                      <Pencil size={11} />
                    </Button>
                    <Button
                      variant="ghost" size="sm" iconOnly type="button"
                      title="Duplicate workflow" aria-label={`Duplicate ${workflow.name}`}
                      className={`${styles.rowAction} ${styles.rowActionAccent}`}
                      onClick={() => onDuplicateWorkflow(workflow.id)}
                    >
                      <Copy size={11} />
                    </Button>
                    <Button
                      variant="ghost" size="sm" iconOnly type="button"
                      title="Delete workflow" aria-label={`Delete ${workflow.name}`}
                      className={`${styles.rowAction} ${styles.rowActionDanger}`}
                      onClick={() => onDeleteWorkflow(workflow.id)}
                    >
                      <Trash2 size={11} />
                    </Button>
                  </div>
                </div>
              );
            })}
            {children.map((child) => renderFolder(child, depth + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={menuRef} className={styles.wrapper}>
      <Button
        variant="secondary"
        size="sm"
        type="button"
        aria-expanded={open}
        aria-controls="workflow-files-menu"
        onClick={() => setOpen((current) => !current)}
        className={styles.trigger}
      >
        <FolderOpen size={13} />
        Files
        <ChevronDown
          size={12}
          className={`${styles.triggerChevron} ${open ? styles.triggerChevronOpen : ""}`}
        />
      </Button>

      {open && (
        <div
          id="workflow-files-menu"
          role="dialog"
          aria-label="Workflow files and folders"
          className={styles.popover}
        >
          <div className={styles.popoverHeader}>
            <div className={styles.headerTitleWrap}>
              <Workflow size={15} className={styles.headerIcon} />
              <span className={styles.headerTitle}>Workspace files</span>
            </div>
            <div className={styles.headerActions}>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                type="button"
                title="Create new folder"
                aria-label="Create new folder"
                className={styles.iconAction}
                onClick={() => {
                  const name = askName("New folder name");
                  if (name) onCreateFolder(name, null);
                }}
              >
                <Folder size={14} />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                iconOnly
                type="button"
                title="Create new workflow file"
                aria-label="Create new workflow file"
                className={`${styles.iconAction} ${styles.iconActionAccent}`}
                onClick={() => {
                  const folderId = folders[0]?.id;
                  if (!folderId) return;
                  const name = askName("New workflow name");
                  if (name) onCreateWorkflow(name, folderId);
                }}
              >
                <Plus size={15} />
              </Button>
            </div>
          </div>

          <div className={styles.searchWrap}>
            <label className={styles.searchBox}>
              <Search size={13} className={styles.searchIcon} />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search workflows..."
                className={styles.searchInput}
              />
              {query && (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={() => setQuery("")}
                  className={styles.clearButton}
                >
                  Clear
                </Button>
              )}
            </label>
          </div>

          <div className={styles.treeScroll}>
            <div className={styles.sectionBar}>
              <span className={styles.sectionLabel}>Workspace</span>
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => {
                  const name = askName("New workflow name");
                  const folderId = folders[0]?.id;
                  if (name && folderId) onCreateWorkflow(name, folderId);
                }}
                className={styles.newFlowButton}
              >
                New flow
              </Button>
            </div>
            {folders
              .filter((folder) => folder.parentId === null)
              .map((folder) => renderFolder(folder))}
            {folders.length === 0 && (
              <div className={styles.emptyFolders}>
                <Folder size={18} className={styles.emptyFolderIcon} />
                No folders yet
              </div>
            )}
          </div>

          <div className={styles.storageFooter}>
            <div className={styles.storageCard}>
              <div className={styles.storageHeader}>
                <span className={styles.storageTitle}>Workspace storage</span>
                <span className={styles.syncedBadge}>Synced locally</span>
              </div>
              <p className={styles.storageMeta}>
                {workflows.length} workflow files · Browser storage
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
