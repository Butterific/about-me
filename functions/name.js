export function onRequest(context) {
  const publicVars = {
    name: context.env.name || "NAME",
  };
  return new Response(JSON.stringify(publicVars), {
    headers: { "Content-Type": "application/json" },
  });
}