import MiniNxLoader from "@/components/ui/MiniNxLoader";

function Spinner({ className }: React.ComponentProps<"svg">) {
  return <MiniNxLoader size={16} className={className} label="Loading" />;
}

export { Spinner };
