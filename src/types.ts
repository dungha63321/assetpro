export type AppRole = 'ADMIN' | 'EMPLOYEE';

export interface AuthUser {
  userId: number;
  username: string;
  employeeId: number;
  fullName: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  departmentId: number;
  departmentName: string;
  position: string | null;
  roleId: number;
  roleName: string;
  role: AppRole;
  gender?: boolean | null;
  dateOfBirth?: string | null;
  status?: boolean;
}

export interface AssetType {
  AssetType_ID: number;
  AssetType_Name: string;
  Description: string | null;
  Is_Active: boolean;
  Asset_Count?: number;
}

export interface Department {
  Department_ID: number;
  Department_Name: string;
  Description: string | null;
  Is_Active: boolean;
  Employee_Count?: number;
  Asset_Count?: number;
}

export interface Employee {
  Employee_ID: number;
  Full_Name: string;
  Gender: boolean | null;
  Date_Of_Birth: string | null;
  Phone: string | null;
  Email: string | null;
  Address: string | null;
  Department_ID: number;
  Department_Name?: string;
  Position: string | null;
  Status: boolean;
  Assigned_Assets?: number;
}

export interface RoleItem {
  Role_ID: number;
  Role_Name: string;
  Description: string | null;
  Is_Active: boolean;
  NormalizedRole: AppRole;
}

export interface UserAccount {
  User_ID: number;
  Username: string;
  Employee_ID: number;
  Email: string | null;
  Phone: string | null;
  Address: string | null;
  Role_ID: number;
  Is_Active: boolean;
  Role_Name: string;
  Full_Name: string;
  Department_Name: string | null;
}

export interface Asset {
  Asset_ID: number;
  Asset_Name: string;
  Asset_Code: string;
  AssetType_ID: number;
  AssetType_Name?: string;
  Department_ID: number | null;
  Department_Name?: string | null;
  Purchase_Date: string | null;
  Purchase_Price: number | null;
  Warranty_Expiry: string | null;
  Asset_Status: string;
  Description: string | null;
  Current_Employee_ID?: number | null;
  Current_Employee_Name?: string | null;
}

export interface Handover {
  Handover_ID: number;
  Asset_ID: number;
  Asset_Code: string;
  Asset_Name: string;
  AssetType_Name?: string;
  Employee_ID?: number;
  Employee_Name?: string;
  Department_ID?: number;
  Department_Name?: string;
  Handover_Date: string;
  Condition: string | null;
  Handover_By_Name?: string | null;
  Handover_Status?: string;
  Note: string | null;
}

export interface Recall {
  Recall_ID: number;
  Asset_ID: number;
  Asset_Code: string;
  Asset_Name: string;
  Employee_ID: number;
  Employee_Name: string;
  Recall_Date: string;
  Condition: string | null;
  Recall_By_Name?: string | null;
  Reason: string | null;
  Note: string | null;
}

export interface Transfer {
  Transfer_ID: number;
  Asset_ID: number;
  Asset_Code: string;
  Asset_Name: string;
  From_Employee_ID: number | null;
  From_Employee_Name: string | null;
  To_Employee_ID: number | null;
  To_Employee_Name: string | null;
  From_Department_ID: number | null;
  From_Department_Name: string | null;
  To_Department_ID: number | null;
  To_Department_Name: string | null;
  Transfer_Date: string;
  Reason: string | null;
  Transfer_By_Name?: string | null;
  Note: string | null;
}

export interface Maintenance {
  Maintenance_ID: number;
  Asset_ID: number;
  Asset_Code: string;
  Asset_Name: string;
  Maintenance_Date: string;
  Maintenance_Type: string | null;
  Description: string | null;
  Cost: number | null;
  Provider: string | null;
  Maintenance_Status: string;
  Completion_Date: string | null;
  Maintenance_By_Name?: string | null;
  Note: string | null;
}

export interface Disposal {
  Disposal_ID: number;
  Asset_ID: number;
  Asset_Code: string;
  Asset_Name: string;
  AssetType_Name?: string;
  Disposal_Date: string;
  Reason: string;
  Disposal_Value: number | null;
  Disposal_Status: string;
  Disposal_By_Name?: string | null;
  Note: string | null;
}

export interface Depreciation {
  Depreciation_ID: number;
  Asset_ID: number;
  Asset_Code: string;
  Asset_Name: string;
  AssetType_Name?: string;
  Purchase_Date?: string | null;
  Asset_Status?: string;
  Depreciation_Date: string;
  Original_Value: number;
  Depreciation_Rate: number;
  Depreciation_Amount: number;
  Remaining_Value: number;
  Note: string | null;
}

export interface AssetHistory {
  History_ID: number;
  Asset_ID: number;
  Asset_Code?: string;
  Asset_Name?: string;
  Employee_ID: number;
  Employee_Name?: string;
  Full_Name?: string;
  Department_Name?: string | null;
  Start_Date: string;
  End_Date: string | null;
  Usage_Status: string;
  Note: string | null;
}

export interface AssetDamageReport {
  Report_ID: number;
  Asset_ID: number;
  Asset_Code: string;
  Asset_Name: string;
  Employee_ID?: number;
  Employee_Name?: string;
  Report_Date: string;
  Damage_Description: string;
  Report_Status: string;
  Processed_Date: string | null;
  Processed_By_Name?: string | null;
  Note: string | null;
}

export interface NotificationItem {
  Notification_ID: number;
  User_ID: number;
  Title: string;
  Message: string;
  Type: string;
  Is_Read: boolean;
  Created_At: string;
}
