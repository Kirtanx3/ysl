import AccessGate from "../access-gate";

export default function DeskLayout({ children }: { children: React.ReactNode }) {
  return <AccessGate>{children}</AccessGate>;
}
