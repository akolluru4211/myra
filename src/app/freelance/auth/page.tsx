import { redirect } from "next/navigation";
export default function AuthPage({searchParams}:{searchParams:{mode?:string}}){
 if(searchParams.mode==='reset') redirect('/auth/forgot-password');
 redirect('/login?next=%2Fworkspace%3Fmode%3Dfreelancer');
}
