import { toMcpApp } from "../../../src/index.js";
import { Form } from "../outcomes/Form.js";
import form from "../outcomes/form.app.js";

export default toMcpApp(Form, { ...form.config, actionErrors: false });
