import { NextRequest, NextResponse } from "next/server";
export async function GET(req:NextRequest) {
  const destination=new URL('/auth/callback',req.url);
  for(const key of ['code','token_hash','type','error','error_code']){const value=req.nextUrl.searchParams.get(key);if(value)destination.searchParams.set(key,value);}
  destination.searchParams.set('next','/freelance');
  return NextResponse.redirect(destination);
}
