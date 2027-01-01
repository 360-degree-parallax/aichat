import "./studio.css";
export const metadata = { title: "FEVER STUDIO" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="st night">{children}</div>;
}
