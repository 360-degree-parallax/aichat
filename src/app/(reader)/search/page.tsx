import { Suspense } from "react";
import { State } from "../cards";
import { Search } from "./search";
export default function Page() {
  return (
    <Suspense fallback={<State />}>
      <Search />
    </Suspense>
  );
}
