import { redirect } from "next/navigation";
// The library became part of the talks. Old links still arrive.
export default function Page() {
  redirect("/talks");
}
