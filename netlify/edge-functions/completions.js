export default async (request, context) => {
  if (request.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  try {
    const bodyText = await request.text();
    const headers = new Headers();
    
    const auth = request.headers.get("authorization");
    if (auth) {
      headers.set("authorization", auth);
    }
    headers.set("content-type", "application/json");

    const response = await fetch("https://router.bynara.id/v1/chat/completions", {
      method: "POST",
      headers: headers,
      body: bodyText
    });

    const resHeaders = new Headers();
    resHeaders.set("content-type", response.headers.get("content-type") || "text/event-stream");
    resHeaders.set("cache-control", "no-cache");
    resHeaders.set("connection", "keep-alive");
    resHeaders.set("access-control-allow-origin", "*");

    return new Response(response.body, {
      status: response.status,
      headers: resHeaders
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
    });
  }
};
