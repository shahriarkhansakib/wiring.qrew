import type { ParsedAppRoute } from "@/lib/routes";
import { SEED_IDS } from "@/lib/seed-ids";
import { terms, withArticle } from "@/lib/terms";

const BUSINESSES_QUESTION = `Which ${terms.tenants} can use Qrew?`;

export interface ChatbotConfig {
  id: string;
  name: string;
  welcome: string;
  prompts: string[];
}

export const CHATBOT_CONFIGS: Record<string, ChatbotConfig> = {
  landing: {
    id: "landing",
    name: "Qrew Guide",
    welcome:
      "I can help you understand Qrew, its workspaces, and how teams use the platform.",
    prompts: [
      "What is Qrew?",
      "What features does Qrew offer?",
      BUSINESSES_QUESTION,
      "How does Qrew work?",
    ],
  },
  platform: {
    id: "platform",
    name: "Platform Assistant",
    welcome:
      `I can guide you through platform ${terms.tenants}, users, and ${terms.tenant} information.`,
    prompts: [
      `How do I manage ${terms.tenants}?`,
      "How do I manage platform users?",
      `How can I check ${terms.tenant} information?`,
    ],
  },
  "super-admin": {
    id: "super-admin",
    name: "Governance Assistant",
    welcome:
      `I can help with platform access, ${terms.tenant} provisioning, and governance activity.`,
    prompts: [
      "How do I manage platform access?",
      `Explain ${terms.tenant} provisioning`,
      "How can I monitor platform activity?",
    ],
  },
  "tenant-landing": {
    id: "tenant-landing",
    name: `${terms.Tenant} Guide`,
    welcome:
      `I can help you find ${terms.tenant} services, workspace access, and support information.`,
    prompts: [
      "What services are available?",
      "How do I access my workspace?",
      "Where can I get help?",
    ],
  },
  tenant: {
    id: "tenant",
    name: `${terms.Tenant} Assistant`,
    welcome: `I can help you manage ${terms.offices}, ${terms.tenant} ${terms.members}, and available modules.`,
    prompts: [
      `How do I manage ${terms.offices}?`,
      `How do I manage ${terms.tenant} ${terms.members}?`,
      "How can I check available modules?",
    ],
  },
  "tenant-super-admin": {
    id: "tenant-super-admin",
    name: `${terms.Tenant} Governance Assistant`,
    welcome:
      `I can help with ${terms.tenant}-level access, ${terms.office} activity, and module availability.`,
    prompts: [
      `How do I manage ${terms.tenant}-level access?`,
      `How can I monitor ${terms.office} activities?`,
      "Explain available modules",
    ],
  },
  office: {
    id: "office",
    name: `${terms.Office} Assistant`,
    welcome:
      `I can guide you through ${terms.office} clients, files, finance, and staff activities.`,
    prompts: [
      "How do I manage clients?",
      `How do I manage ${terms.office} files?`,
      "Explain finance management",
      "How do I manage staff activities?",
    ],
  },
  "office-ecommerce": {
    id: "office-ecommerce",
    name: `${terms.Office} Commerce Assistant`,
    welcome:
      "I can help with orders, stock levels, customer reviews, and fulfillment statuses.",
    prompts: [
      "How do I manage orders?",
      "How do I check product stock?",
      "Which products are low in stock?",
      "How do I manage customer reviews?",
      "Explain order statuses",
    ],
  },
  "office-admin": {
    id: "office-admin",
    name: `${terms.Office} Admin Assistant`,
    welcome:
      `I can help you manage ${terms.office} staff, responsibilities, and operational activity.`,
    prompts: [
      `How do I manage ${terms.office} staff?`,
      "How do I assign responsibilities?",
      `How do I monitor ${terms.office} activities?`,
    ],
  },
  "office-config": {
    id: "office-config",
    name: "Configuration Assistant",
    welcome:
      "I can guide provider-side module configuration, fields, workflows, navigation, and publishing.",
    prompts: [
      "How do I configure modules?",
      "How do I add custom fields?",
      "How do I configure workflows?",
      `How do I manage ${terms.office} navigation?`,
      "How do I preview configuration changes?",
      "How do I publish a configuration?",
    ],
  },
};

const EXACT_RESPONSES: Record<string, string> = {
  "What is Qrew?":
    `Qrew is a multi-tenant operations platform organized across platform, ${terms.tenant}, ${terms.office}, department, and ${terms.member} levels.`,
  "What features does Qrew offer?":
    `Qrew includes workspace navigation, ${terms.tenant} and ${terms.office} management, role controls, configuration tools, records, and operational views.`,
  [BUSINESSES_QUESTION]:
    `Qrew can support organizations that need coordinated operations across multiple ${terms.offices}, teams, or ${terms.tenant} entities.`,
  "How does Qrew work?":
    `Each user works within a defined workspace context. Platform, ${terms.tenant}, ${terms.office}, and configuration areas keep navigation and responsibilities separated.`,
  "How do I manage tenants?":
    `Open the ${terms.Tenants} area to review ${terms.tenant} details, manage access status, and inspect associated ${terms.offices} and ${terms.members}.`,
  "How do I manage platform users?":
    "Use the Platform Access area to review platform users and role assignments. Changes should remain within authorized platform administration.",
  "How can I check tenant information?":
    `Open ${withArticle(terms.tenant)} from the ${terms.Tenants} directory to review its profile, ${terms.offices}, ${terms.members}, and operational status.`,
  "How do I manage platform access?":
    "Use Platform Access and the permission catalog to review authorized roles and governance assignments.",
  "Explain tenant provisioning":
    `${terms.Tenant} provisioning creates the ${terms.tenant} context, then assigns its ${terms.offices}, administrative roles, and enabled modules.`,
  "How can I monitor platform activity?":
    "Use audit logs and system health views to review recorded platform activity and operational status.",
  "What services are available?":
    `Available services depend on the ${terms.tenant} and enabled modules. Use the ${terms.tenant} navigation to find active ${terms.offices} and services.`,
  "How do I access my workspace?":
    `Use the ${terms.Tenant} Admin Panel or sign in through the ${terms.tenant} entry point, then select the workspace assigned to your role.`,
  "Where can I get help?":
    `Use this assistant for general navigation guidance or contact the ${terms.tenant} support channel shown in your workspace.`,
  "How do I manage offices?":
    `Open ${terms.Offices} to review existing locations, add or update ${terms.office} details, and confirm ${terms.tenant} assignments.`,
  "How do I manage tenant members?":
    `Open ${terms.Members} to review the ${terms.tenant} ${terms.member} list and manage their ${terms.office} or role assignments.`,
  "How can I check available modules?":
    `Open Settings or Modules where available to review which ${terms.tenant} features are enabled.`,
  "How do I manage tenant-level access?":
    `Use ${terms.tenant} access controls to review administrative roles and assign permissions within the ${terms.tenant} boundary.`,
  "How can I monitor office activities?":
    `Use ${terms.office} activity and audit views to review recent operational changes and assigned responsibilities.`,
  "Explain available modules":
    `Available modules are the ${terms.tenant}-enabled features configured for each ${terms.office} and workspace.`,
  "How do I manage clients?":
    `Open the Clients view to review and maintain ${terms.office} client records.`,
  "How do I manage office files?":
    `Open Files to organize and review documents associated with the ${terms.office}.`,
  "Explain finance management":
    `Use the Financials view to review ${terms.office} transactions and finance activity within the available mock workspace.`,
  "How do I manage staff activities?":
    "Open Staffs or department views to review assignments and operational activities.",
  "How do I manage orders?":
    "Open Orders to review customer orders and update their fulfillment status.",
  "How do I check product stock?":
    "Open Products & Inventory to review quantities and availability for each product.",
  "Which products are low in stock?":
    "The low-stock view shows Sundarban Honey and Jute Market Tote in the current mock catalog.",
  "How do I manage customer reviews?":
    "Open order or product details to inspect customer feedback and toggle Published or Hidden review status.",
  "Explain order statuses":
    "Pending is awaiting processing, Processing is being prepared, Shipped is in transit, and Delivered is complete. Cancelled orders are stopped.",
  "How do I manage office staff?":
    `Open Staff Management to review staff records and update authorized ${terms.office} assignments.`,
  "How do I assign responsibilities?":
    `Open Staff or Department views to assign roles and responsibilities within the ${terms.office} structure.`,
  "How do I configure modules?":
    `Open Module Configuration to enable or review the provider-defined features available to ${terms.offices}.`,
  "How do I add custom fields?":
    "Open Customize Fields, choose the relevant module, and define the field with its validation and display settings.",
  "How do I configure workflows?":
    "Open Workflow settings to define stages, transitions, and the responsibilities at each step.",
  "How do I manage office navigation?":
    `Open navigation configuration to arrange enabled modules and determine where each ${terms.office} feature appears.`,
  "How do I preview configuration changes?":
    "Use the configuration preview or preview mode before applying a publish action.",
  "How do I publish a configuration?":
    `Review the configuration and use Publish only after verifying that the enabled modules and fields match the ${terms.tenant} requirements.`,
};

export function resolveChatbotConfig(
  route: ParsedAppRoute | null,
  officeId?: string
): ChatbotConfig | null {
  if (!route || route.isProfile) return null;
  if (route.workspace === "landing") return CHATBOT_CONFIGS.landing;
  if (route.workspace === "tenant-landing") return CHATBOT_CONFIGS["tenant-landing"];
  if (route.workspace === "office" && officeId === SEED_IDS.office.chittagong) {
    return CHATBOT_CONFIGS["office-ecommerce"];
  }
  if (route.workspace === "office") return CHATBOT_CONFIGS.office;
  return CHATBOT_CONFIGS[route.workspace] || null;
}

export function respondToPrompt(text: string): string {
  const direct = EXACT_RESPONSES[text];
  if (direct) return direct;

  const question = text.toLowerCase();
  const keywords: Array<[string, string]> = [
    [
      "tenant",
      `${terms.Tenant} tools are available in the ${terms.tenant} directory and ${terms.tenant} workspace. Review the relevant ${terms.office}, ${terms.member}, or access view for the task.`,
    ],
    [
      "office",
      `${terms.Office} tools are separated into workplace operations, administration, and provider-side configuration. The available option depends on the active context.`,
    ],
    [
      "module",
      `Module availability is controlled by provider configuration and ${terms.tenant} entitlements.`,
    ],
    [
      "stock",
      "Open Inventory or Products to review quantities. Items marked low stock need attention.",
    ],
    [
      "order",
      "Open Orders to review the order list and update fulfillment status.",
    ],
    [
      "staff",
      "Open Staff or Staff Management to review team assignments and responsibilities.",
    ],
    ["field", `Custom fields are configured in ${terms.Office} Config under Customize Fields.`],
    [
      "workflow",
      `Workflow stages and transitions can be configured in the ${terms.Office} Config workflow area.`,
    ],
    [
      "publish",
      `Publishing applies a reviewed provider configuration to the configured ${terms.office} scope.`,
    ],
    [
      "access",
      "Access controls should be reviewed only in the role or permission area for the active workspace.",
    ],
    [
      "help",
      "Describe the area or task you need help with, and I can point you to the matching workspace view.",
    ],
  ];

  for (const [keyword, response] of keywords) {
    if (question.includes(keyword)) return response;
  }

  return "I can help with navigation and general guidance in this workspace. Try one of the suggested prompts or ask about a specific feature.";
}
