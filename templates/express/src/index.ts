import { app } from "./app.ts";

const port = Number(process.env.PORT ?? __PORT__);

app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
