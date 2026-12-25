import { toMcpApp } from "../../../src/index.js";
import form from "../outcomes/form.app.js";
import { Form } from "../outcomes/Form.js";

export default toMcpApp(Form, { ...form.config, actionErrors: false });
