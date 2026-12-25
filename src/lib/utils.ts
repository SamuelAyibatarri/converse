import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { HTTP_API_URL } from "./data"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export async function verifyJWT(): Promise<boolean> {
  const localData = JSON.parse(localStorage.getItem("user_data")??'{"failure": true}');
  console.log('[verifyJWT] localData:', localData);
  if (localData?.failure) return false;
  const userId: string = localData.userData.id;
  const role: string = localData.userData.role;
  const formData: {userId: string, role: string } = {
    userId: userId, role: role
  }
  console.log('[verifyJWT] calling /api/verifyJWT with token:', localData.token?.slice(0, 20) + '...');
  const response = await fetch(`${HTTP_API_URL}/api/verifyJWT`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${localData.token}`
    },
    body: JSON.stringify(formData)
  })

  console.log('[verifyJWT] response.ok:', response.ok);
  if (!response.ok) return false;
  return true;
}