import "./brand.css";
import logo from "./logo.png";

export function Brand() {
  return (
    <header className="brand">
      <img src={logo} alt="logo" />
      <h1>{import.meta.env.VITE_GREETING}</h1>
    </header>
  );
}
