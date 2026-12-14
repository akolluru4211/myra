import {queryDb} from "@/lib/db-server";

export const roster = `SELECT p.id, p.name, a.email AS "workEmail", p.role,
 s.department, s.designation FROM public.profiles p JOIN auth.users a ON p.id=a.id
 LEFT JOIN public.staff_assignments s ON s.employee_id=p.id
 WHERE upper(p.role::text) IN ('EMPLOYEE','STAFF','HR','ADMIN','FOUNDER','SUPER_ADMIN')
 AND a.deleted_at IS NULL AND (a.banned_until IS NULL OR a.banned_until<=now())
 AND coalesce(to_jsonb(p)->>'is_suspended','false')<>'true'
 AND upper(coalesce(to_jsonb(p)->>'status','ACTIVE')) NOT IN ('DISABLED','SUSPENDED','BANNED')`;

export async function payroll(employee?:string) {
 return (await queryDb(`SELECT r.id,r.employee_id AS "employeeId",p.name AS "employeeName",s.department,
 to_char(period,'YYYY-MM') AS "payPeriod",base::float AS "baseSalary",
 allowances::float AS "totalAllowances",deductions::float AS "totalDeductions",
 (base+allowances-deductions)::float AS "netPay",
 CASE WHEN paid_at IS NULL THEN 'PENDING' ELSE 'PAID' END AS "paymentStatus",paid_at AS "disbursedAt"
 FROM public.staff_payroll r JOIN public.profiles p ON p.id=r.employee_id
 LEFT JOIN public.staff_assignments s ON s.employee_id=r.employee_id
 WHERE ($1::uuid IS NULL OR r.employee_id=$1) ORDER BY period DESC,r.created_at DESC`,[employee??null])).rows;
}
