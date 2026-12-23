import { createRoot } from "react-dom/client";
import "./base.css";
import { Page } from "./page.js";

createRoot(document.getElementById("root") as HTMLElement).render(<Page />);
