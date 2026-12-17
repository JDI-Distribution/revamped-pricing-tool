import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";

document.title = "Recipe Book";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>
);
