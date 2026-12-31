export interface Department {
  id: string
  name: string
  description?: string | null
  priority_order?: number
  availability_deadline_day?: number
  parent_id?: string | null
  organization_id?: string
}

export interface DepartmentFunction {
  id: string
  name: string
  description?: string | null
}
