export interface Department {
  id: string;
  officeId: string;
  name: string;
  code: string;
  leadName: string;
  capacity: number;
  status: string;
  description: string;
  createdAt?: string;
}

export interface DepartmentMember {
  id: string;
  deptId: string;
  userId: string;
  deptRole: string;
  shift: string;
  status: string;
}

export interface DepartmentMemberWithUser extends DepartmentMember {
  user: {
    id?: string;
    name: string;
    email: string;
    platformRole?: string;
  };
}

export interface MemberTask {
  id: string;
  userId: string;
  deptId: string;
  title: string;
  status: string;
  priority: string;
  dueTime: string;
  category: string;
}

export interface MemberActivity {
  id: string;
  userId: string;
  title: string;
  description: string;
  timestamp: string;
  type: string;
}
