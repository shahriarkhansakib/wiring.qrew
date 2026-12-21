import type { FieldDefinitionDto } from "@/contracts";
import { uuidV7 } from "@/lib/uuid-v7";

export function seedFileFieldDefinitions(
  tenantId: string,
  officeId: string,
  now: string
): FieldDefinitionDto[] {
  return [
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "file",
      key: "reference_code",
      label: "Reference Code",
      type: "text",
      required: false,
      options: [],
      sortOrder: 10,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "file",
      key: "priority",
      label: "Priority",
      type: "select",
      required: false,
      options: ["Standard", "Express", "Urgent"],
      sortOrder: 20,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: uuidV7(),
      tenantId,
      officeId,
      entity: "file",
      key: "clearance_notes",
      label: "Clearance Notes",
      type: "textarea",
      required: false,
      options: [],
      sortOrder: 30,
      retiredAt: null,
      createdAt: now,
      updatedAt: now,
    },
  ];
}
