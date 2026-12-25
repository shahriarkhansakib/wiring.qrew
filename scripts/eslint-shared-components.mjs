/**
 * ESLint rule `qrew-ui/use-shared-components`: a hand-made table, dialog, tab list, menu or switch
 * outside `src/components/ui/` fails, and the message names the shared component to use.
 * The paths that may build their own are listed, with the reason, in eslint.config.mjs.
 */
const ELEMENTS = {
  table: "`DataTable`",
  dialog: "`Modal`, `ConfirmDialog` or `Drawer`",
};

const ROLES = {
  dialog: ELEMENTS.dialog,
  alertdialog: "`ConfirmDialog`",
  tablist: "`Tabs` or `SegmentedPills`",
  menu: "`DropdownMenu`",
  switch: "`Switch`",
};

/** The strings a `role` value can be written as: a literal, or either side of a condition. */
function roleValues(node) {
  switch (node?.type) {
    case "Literal":
      return typeof node.value === "string" ? [node.value] : [];
    case "TemplateLiteral":
      return node.expressions.length === 0 ? [node.quasis[0].value.cooked] : [];
    case "JSXExpressionContainer":
    case "TSAsExpression":
      return roleValues(node.expression);
    case "ConditionalExpression":
      return [...roleValues(node.consequent), ...roleValues(node.alternate)];
    case "LogicalExpression":
      return [...roleValues(node.left), ...roleValues(node.right)];
    default:
      return [];
  }
}

const rule = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      shared: 'Use {{replacement}} from "@/components/ui" instead of a hand-made {{found}}.',
    },
  },
  create(context) {
    const report = (node, found, replacement) =>
      context.report({ node, messageId: "shared", data: { found, replacement } });
    return {
      JSXOpeningElement(node) {
        const name = node.name.type === "JSXIdentifier" ? node.name.name : "";
        if (Object.hasOwn(ELEMENTS, name)) {
          report(node, `<${name}>`, ELEMENTS[name]);
          return;
        }
        const role = node.attributes.find(
          (attribute) => attribute.type === "JSXAttribute" && attribute.name.name === "role",
        );
        const found = roleValues(role?.value)
          .flatMap((value) => value.trim().split(/\s+/))
          .find((value) => Object.hasOwn(ROLES, value));
        if (found) report(node, `role="${found}"`, ROLES[found]);
      },
    };
  },
};

const plugin = { rules: { "use-shared-components": rule } };

export default plugin;
