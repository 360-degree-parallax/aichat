"use client";
import { State } from "../cards";
import { useReader } from "../frame";
import { Bands } from "./bands";
export default function Talks() {
  const { library, libraryError, reloadLibrary } = useReader();
  if (!library) return <State error={libraryError} retry={reloadLibrary} />;
  return <Bands sessions={library.sessions} />;
}
