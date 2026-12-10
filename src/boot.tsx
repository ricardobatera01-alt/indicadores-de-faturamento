import { createRoot } from "react-dom/client";
import "tailwindcss/preflight.css";
import "./styles.css";
import Dashboard from "./page";

createRoot(document.getElementById("root")!).render(<Dashboard />);
