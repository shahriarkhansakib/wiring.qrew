import { SEED_IDS } from "../seed-ids";
import type {
  Department,
  DepartmentMember,
  MemberActivity,
  MemberTask,
} from "../types/organisation";

export const ORGANISATION_SEED: {
  departments: Department[];
  departmentMembers: DepartmentMember[];
  memberTasks: MemberTask[];
  memberActivity: MemberActivity[];
} = {
  departments: [
    { id: SEED_IDS.department.chittagongOps, officeId: SEED_IDS.office.chittagong, name: "Port Operations", code: "OPS", leadName: "Rafiqul Islam", capacity: 15, status: "Active", description: "Container terminal dispatch, berths, and vessel clearance" },
    { id: SEED_IDS.department.chittagongLogistics, officeId: SEED_IDS.office.chittagong, name: "Fleet & Logistics", code: "LOG", leadName: "Jack Rahman", capacity: 10, status: "Active", description: "Heavy transport logistics, truck fleets, and freight forwarding" },
    { id: SEED_IDS.department.chittagongSecurity, officeId: SEED_IDS.office.chittagong, name: "Facility Security", code: "SEC", leadName: "Nusrat Jahan", capacity: 8, status: "Active", description: "CCTV surveillance, entry-exit gate control, and safety protocols" },
    { id: SEED_IDS.department.chittagongCustoms, officeId: SEED_IDS.office.chittagong, name: "Customs & Compliance", code: "CST", leadName: "Tanvir Hasan", capacity: 6, status: "Active", description: "Tariff verification, regulatory filings, and inspection oversight" },
    { id: SEED_IDS.department.monglaOps, officeId: SEED_IDS.office.mongla, name: "Maritime Cargo & Dispatch", code: "MCD", leadName: "Tanvir Hasan", capacity: 12, status: "Active", description: "Mongla jetty cargo operations, lighter vessel coordination, and customs handling" },
    { id: SEED_IDS.department.dhakaOps, officeId: SEED_IDS.office.dhaka, name: "Central Logistics Dispatch", code: "CLD", leadName: "Tariqul Alam", capacity: 20, status: "Active", description: "National freight scheduling, supply chain routing, and vendor management" },
    { id: SEED_IDS.department.sylhetOps, officeId: SEED_IDS.office.sylhet, name: "Regional Cargo & Transit", code: "RCT", leadName: "Mina Chowdhury", capacity: 10, status: "Active", description: "Northeast zone warehousing, tea and agro cargo logistics" },
  ],
  departmentMembers: [
    { id: "94eb44ee-9e0f-7527-bd7a-768334a41f7e", deptId: SEED_IDS.department.chittagongOps, userId: SEED_IDS.user.rafiq, deptRole: "Department Lead", shift: "Morning (08:00 - 16:00)", status: "On Duty" },
    { id: "4406a777-248a-77fa-8f95-f236e39fa288", deptId: SEED_IDS.department.chittagongOps, userId: SEED_IDS.user.nusrat, deptRole: "Operations Specialist", shift: "Morning (08:00 - 16:00)", status: "On Duty" },
    { id: "d57dcc87-ab89-7b4e-aaa2-c13d7adbafc1", deptId: SEED_IDS.department.chittagongLogistics, userId: SEED_IDS.user.jack, deptRole: "Logistics Supervisor", shift: "Evening (14:00 - 22:00)", status: "Upcoming" },
    { id: "14329c36-db85-7434-90ff-d09168d5f64d", deptId: SEED_IDS.department.chittagongSecurity, userId: SEED_IDS.user.tanvir, deptRole: "Security Officer", shift: "Night (22:00 - 06:00)", status: "Off Duty" },
    { id: "d1583295-a58a-7823-9752-a4b5f69d4d9c", deptId: SEED_IDS.department.dhakaOps, userId: SEED_IDS.user.tariq, deptRole: "Department Lead", shift: "Morning (08:00 - 16:00)", status: "On Duty" },
    { id: "97651615-2844-7a88-8cc4-be61d905914d", deptId: SEED_IDS.department.sylhetOps, userId: SEED_IDS.user.mina, deptRole: "Department Lead", shift: "Morning (08:00 - 16:00)", status: "On Duty" },
  ],
  memberTasks: [
    { id: "80d11b1e-dcf2-7f19-9ea2-e05f1056507b", userId: SEED_IDS.user.nusrat, deptId: SEED_IDS.department.chittagongOps, title: "Verify inbound cargo manifests for Berth 4", status: "Completed", priority: "High", dueTime: "11:00 AM", category: "Compliance" },
    { id: "98099288-22c5-7b87-a9a7-1a044b1876b5", userId: SEED_IDS.user.nusrat, deptId: SEED_IDS.department.chittagongOps, title: "Conduct dock gantry crane equipment safety checklist", status: "In Progress", priority: "High", dueTime: "02:30 PM", category: "Inspection" },
    { id: "afe11e45-1ca3-79c2-844a-d0a80eb42740", userId: SEED_IDS.user.nusrat, deptId: SEED_IDS.department.chittagongOps, title: "Submit end-of-shift dispatch report to Rafiqul Islam", status: "Pending", priority: "Normal", dueTime: "03:45 PM", category: "Reporting" },
    { id: "784d7002-9558-7d25-8fce-0fc482e1187f", userId: SEED_IDS.user.jack, deptId: SEED_IDS.department.chittagongLogistics, title: "Audit fleet fuel consumption logs for October", status: "Completed", priority: "Normal", dueTime: "04:00 PM", category: "Audit" },
    { id: "c4bb1ff9-21ca-7b1f-85b8-bc86600e5e63", userId: SEED_IDS.user.jack, deptId: SEED_IDS.department.chittagongLogistics, title: "Dispatch trailer convoy 12-B to Dhaka corridor", status: "In Progress", priority: "High", dueTime: "06:00 PM", category: "Dispatch" },
    { id: "c11c14c3-de29-7be5-bdf5-ddba0b9b7659", userId: SEED_IDS.user.rafiq, deptId: SEED_IDS.department.chittagongOps, title: "Review port authority customs clearance backlog", status: "In Progress", priority: "High", dueTime: "01:00 PM", category: "Review" },
    { id: "ad253a35-824a-7263-928d-3f7ea77c4aaf", userId: SEED_IDS.user.mina, deptId: SEED_IDS.department.dhakaOps, title: "Authorize quarterly agricultural commodity futures", status: "Pending", priority: "High", dueTime: "04:30 PM", category: "Trading" },
    { id: "ab55e023-530d-706d-868a-3ffd6182ae3f", userId: SEED_IDS.user.tanvir, deptId: SEED_IDS.department.chittagongSecurity, title: "Patrol Gate 3 biometric access terminals", status: "In Progress", priority: "Normal", dueTime: "11:30 PM", category: "Security" },
  ],
  memberActivity: [
    { id: "3602344f-cdb8-702c-b68a-0444da923762", userId: SEED_IDS.user.nusrat, title: "Shift Check-In", description: "Checked in for Morning Shift (08:00 - 16:00) at Terminal 1", timestamp: "Today, 07:54 AM", type: "checkin" },
    { id: "8bc5e5ac-ab8c-702f-bda1-b5559cbbc5ae", userId: SEED_IDS.user.nusrat, title: "Task Completed", description: 'Marked "Verify inbound cargo manifests" as Completed', timestamp: "Today, 10:48 AM", type: "task" },
    { id: "5780f6dc-5320-71a7-8f73-e8a81d484b91", userId: SEED_IDS.user.nusrat, title: "Safety Protocol Acknowledged", description: "Read and acknowledged Terminal Safety Circular #402", timestamp: "Yesterday, 03:15 PM", type: "system" },
  ],
};
