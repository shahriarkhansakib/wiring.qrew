import type { Connection, EdgeChangeset, NodeChangeset, XYPosition } from "@xyflow/react";
import type { StateFlowNode, StateNodeData, TransitionFlowEdge } from "@/features/qrewflow/types/workflow";

export interface WorkflowCanvasProps {
  workflowId: string;
  theme: "light" | "dark";
  nodes: StateFlowNode[];
  edges: TransitionFlowEdge[];
  onNodesChange: (changes: NodeChangeset<StateFlowNode>) => void;
  onEdgesChange: (changes: EdgeChangeset<TransitionFlowEdge>) => void;
  onConnect: (connection: Connection) => void;
  isValidConnection: (connection: Connection | TransitionFlowEdge) => boolean;
  onNodeClick: (node: StateFlowNode) => void;
  onUpdateNodeData: (id: string, data: StateNodeData) => void;
  onEdgeClick: (edge: TransitionFlowEdge) => void;
  onSelectionChange: (selection: { nodes: StateFlowNode[]; edges: TransitionFlowEdge[] }) => void;
  selectedNodeId: string | null;
  onPaneClick: () => void;
  onNodeDragStart: () => void;
  onNodeDragStop: () => void;
  onAutoLayout: () => void;
  onAddState: (position: XYPosition) => void;
  onRegisterAddState: (addState: () => void) => void;
  onDeleteEdge: (edgeId: string) => void;
  onUpdateEdgeLabel: (edgeId: string, label: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onInsertNodeOnEdge: (edgeId: string) => void;
}
