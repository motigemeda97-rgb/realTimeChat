import "./App.css";
import { SignInButton, SignUpButton, UserButton } from "@clerk/react";

function App() {
  return (
    <div>
      <h1>My app</h1>

      <SignInButton mode="modal" />
      <SignUpButton mode="modal" />
      <UserButton />
    </div>
  );
}

export default App;