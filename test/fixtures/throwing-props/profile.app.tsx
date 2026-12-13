import { toMcpApp } from "../../../src/index.js";

function Profile({ name }: { name: string }) {
  return <h1>{name}</h1>;
}

// props throws when the open tool's data has no `user`.
export default toMcpApp(Profile, {
  name: "profile",
  description: "Show the user's profile.",
  props: (data: { user: { name: string } }) => ({ name: data.user.name }),
});
