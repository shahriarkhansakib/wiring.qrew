import type {
  Department,
  DepartmentMember,
  DepartmentMemberWithUser,
  MemberActivity,
  MemberTask,
} from "../types/organisation";
import { uuidV7 } from "../uuid-v7";
import type { StoreContext } from "./context";

export function getDepartments(ctx: StoreContext, officeId: string | null = null): Department[] {
  if (!ctx.data.departments) ctx.data.departments = [];
  if (officeId) {
    return ctx.data.departments.filter((d) => d.officeId === officeId);
  }
  return [...ctx.data.departments];
}

export function getDepartmentById(ctx: StoreContext, deptId?: string | null): Department | null {
  if (!deptId || !ctx.data.departments) return null;
  return ctx.data.departments.find((d) => d.id === deptId) || null;
}

export function createDepartment(
  ctx: StoreContext,
  deptData: {
    officeId: string;
    name: string;
    code?: string;
    leadName?: string;
    capacity?: number | string;
    status?: string;
    description?: string;
  },
): Department {
  if (!ctx.data.departments) ctx.data.departments = [];
  const id = uuidV7();
  const newDept: Department = {
    id,
    officeId: deptData.officeId,
    name: (deptData.name || "").trim(),
    code: (deptData.code || "GEN").toUpperCase().trim(),
    leadName: (deptData.leadName || "Unassigned").trim(),
    capacity: parseInt(String(deptData.capacity ?? 10), 10) || 10,
    status: deptData.status || "Active",
    description: (deptData.description || "").trim(),
    createdAt: new Date().toISOString().split("T")[0],
  };

  ctx.data.departments.push(newDept);
  const office = ctx.getOfficeById(deptData.officeId);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "CREATE_DEPT",
    "Department",
    id,
    `Provisioned department "${newDept.name}" [${newDept.code}] at ${office ? office.name : deptData.officeId}`,
  );

  ctx.save();
  return newDept;
}

export function updateDepartment(
  ctx: StoreContext,
  deptId: string,
  updates: Partial<Department>,
): Department {
  const dept = getDepartmentById(ctx, deptId);
  if (!dept) throw new Error("Department not found");

  if (updates.name) dept.name = updates.name.trim();
  if (updates.code) dept.code = updates.code.toUpperCase().trim();
  if (updates.leadName) dept.leadName = updates.leadName.trim();
  if (updates.capacity !== undefined) dept.capacity = parseInt(String(updates.capacity), 10);
  if (updates.status) dept.status = updates.status;
  if (updates.description !== undefined) dept.description = updates.description.trim();

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "UPDATE_DEPT",
    "Department",
    deptId,
    `Updated settings for department "${dept.name}"`,
  );

  ctx.save();
  return dept;
}

export function deleteDepartment(ctx: StoreContext, deptId: string): boolean {
  const dept = getDepartmentById(ctx, deptId);
  if (!dept) throw new Error("Department not found");

  const deptName = dept.name;
  ctx.data.departments = ctx.data.departments.filter((d) => d.id !== deptId);
  if (ctx.data.departmentMembers) {
    ctx.data.departmentMembers = ctx.data.departmentMembers.filter((dm) => dm.deptId !== deptId);
  }

  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "DELETE_DEPT",
    "Department",
    deptId,
    `Deprovisioned department "${deptName}" and reallocated roster`,
  );

  ctx.save();
  return true;
}

export function getDepartmentMembers(
  ctx: StoreContext,
  deptId: string | null = null,
): DepartmentMemberWithUser[] {
  if (!ctx.data.departmentMembers) ctx.data.departmentMembers = [];
  const list = deptId
    ? ctx.data.departmentMembers.filter((dm) => dm.deptId === deptId)
    : ctx.data.departmentMembers;

  return list.map((dm) => {
    const user = ctx.getUserById(dm.userId) || { name: "Unknown User", email: "", platformRole: "Staff" };
    return { ...dm, user };
  });
}

export function addDepartmentMember(
  ctx: StoreContext,
  deptId: string,
  userId: string,
  deptRole = "Staff Specialist",
  shift = "Standard Day (09:00 - 18:00)",
): DepartmentMember {
  if (!ctx.data.departmentMembers) ctx.data.departmentMembers = [];
  const existing = ctx.data.departmentMembers.find((dm) => dm.deptId === deptId && dm.userId === userId);
  if (existing) {
    existing.deptRole = deptRole;
    existing.shift = shift;
    ctx.save();
    return existing;
  }

  const id = uuidV7();
  const newAssignment: DepartmentMember = {
    id,
    deptId,
    userId,
    deptRole,
    shift,
    status: "On Duty",
  };

  ctx.data.departmentMembers.push(newAssignment);

  const user = ctx.getUserById(userId);
  const dept = getDepartmentById(ctx, deptId);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "ASSIGN_DEPT_MEMBER",
    "Department Member",
    id,
    `Assigned ${user ? user.name : userId} to ${dept ? dept.name : deptId} as ${deptRole}`,
  );

  ctx.save();
  return newAssignment;
}

export function removeDepartmentMember(ctx: StoreContext, memberId: string): boolean {
  if (!ctx.data.departmentMembers) return false;
  const member = ctx.data.departmentMembers.find((m) => m.id === memberId);
  if (!member) return false;

  const user = ctx.getUserById(member.userId);
  const dept = getDepartmentById(ctx, member.deptId);

  ctx.data.departmentMembers = ctx.data.departmentMembers.filter((m) => m.id !== memberId);
  ctx.addAuditLog(
    ctx.data.currentUser.name,
    "REMOVE_DEPT_MEMBER",
    "Department Member",
    memberId,
    `Removed ${user ? user.name : "Member"} from ${dept ? dept.name : "Department"}`,
  );

  ctx.save();
  return true;
}

export function getMemberTasks(ctx: StoreContext, userId: string | null = null): MemberTask[] {
  if (!ctx.data.memberTasks) ctx.data.memberTasks = [];
  if (userId) {
    return ctx.data.memberTasks.filter((t) => t.userId === userId);
  }
  return [...ctx.data.memberTasks];
}

export function getTasksByDepartment(ctx: StoreContext, deptId: string): MemberTask[] {
  if (!ctx.data.memberTasks) ctx.data.memberTasks = [];
  return ctx.data.memberTasks.filter((t) => t.deptId === deptId);
}

export function toggleTaskStatus(ctx: StoreContext, taskId: string): MemberTask | null {
  if (!ctx.data.memberTasks) return null;
  const task = ctx.data.memberTasks.find((t) => t.id === taskId);
  if (!task) return null;

  task.status = task.status === "Completed" ? "In Progress" : "Completed";
  addMemberActivity(
    ctx,
    task.userId,
    task.status === "Completed" ? "Task Completed" : "Task Reopened",
    `Marked task "${task.title}" as ${task.status}`,
    "task",
  );

  ctx.save();
  return task;
}

export function createMemberTask(
  ctx: StoreContext,
  userId: string,
  deptId: string,
  title: string,
  priority = "Normal",
  dueTime = "Today",
  category = "Operations",
): MemberTask {
  if (!ctx.data.memberTasks) ctx.data.memberTasks = [];
  const id = uuidV7();
  const newTask: MemberTask = {
    id,
    userId,
    deptId,
    title: title.trim(),
    priority,
    dueTime,
    category,
    status: "Pending",
  };
  ctx.data.memberTasks.unshift(newTask);

  addMemberActivity(
    ctx,
    userId,
    "New Task Assigned",
    `Assigned task: "${newTask.title}" [${priority} Priority]`,
    "task",
  );

  ctx.save();
  return newTask;
}

export function getMemberActivities(ctx: StoreContext, userId: string): MemberActivity[] {
  if (!ctx.data.memberActivity) ctx.data.memberActivity = [];
  return ctx.data.memberActivity.filter((a) => a.userId === userId);
}

export function addMemberActivity(
  ctx: StoreContext,
  userId: string,
  title: string,
  description: string,
  type = "general",
): MemberActivity {
  if (!ctx.data.memberActivity) ctx.data.memberActivity = [];
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const timeStr = `${pad(now.getHours())}:${pad(now.getMinutes())}`;

  const newActivity: MemberActivity = {
    id: uuidV7(),
    userId,
    title,
    description,
    timestamp: `Today, ${timeStr}`,
    type,
  };
  ctx.data.memberActivity.unshift(newActivity);
  if (ctx.data.memberActivity.length > 50) ctx.data.memberActivity.pop();
  ctx.save();
  return newActivity;
}
