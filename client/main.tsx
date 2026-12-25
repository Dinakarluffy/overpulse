import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
function App() {
  const [status, setStatus] = useState("Connecting…");
  useEffect(() => {
    fetch("/api/matches/demo")
      .then((r) => r.json<{ id: string }>())
      .then((m) => setStatus("Match · " + m.id))
      .catch(() => setStatus("Unable to connect"));
  }, []);
  return (
    <main>
      <h1>Krikbuzz Live</h1>
      <p role="status">{status}</p>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
