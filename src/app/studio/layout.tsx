import "./studio.css";
export const metadata = { title: "FEVER Studio" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <div className="st">{children}</div>;
}
