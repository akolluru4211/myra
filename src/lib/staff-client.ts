import type * as services from "./db-service";
import type {Candidate,EmployeeTask,EmployeeOKR,TeamMember,LeaveRequest,EmployeeDocument,PayrollRecord} from "./types";

export async function staffRequest(path:string,body?:unknown){
 const res=await fetch("/api/employee/"+path,{cache:"no-store",...(body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const data=await res.json();
 if(!res.ok)throw Error(data.error||"Request failed");
 return data;
}
export const records=(hr=false):Promise<{tasks:EmployeeTask[],goals:EmployeeOKR[],candidates:Candidate[],team:TeamMember[],leaves:LeaveRequest[],documents:EmployeeDocument[]}>=>staffRequest(hr?"records?scope=hr":"records");
export const payslips=async(hr=false):Promise<PayrollRecord[]> => (await staffRequest(hr?"payroll?scope=hr":"payroll")).payroll;
export const saveCandidate:typeof services.saveCandidate=value=>staffRequest("records",{action:"candidate",value});
export const moveCandidateStage:typeof services.moveCandidateStage=(id,value)=>staffRequest("records",{action:"stage",id,value});
export const processLeaveDecision:typeof services.processLeaveDecision=(id,value)=>staffRequest("records",{action:"decision",id,value});
export const submitLeaveRequest:typeof services.submitLeaveRequest=value=>staffRequest("records",{action:"leave",value});
export const saveEmployeeTask:typeof services.saveEmployeeTask=value=>staffRequest("records",{action:"task",value});
export const updateTaskStatus:typeof services.updateTaskStatus=(id,value)=>staffRequest("records",{action:"status",id,value});
