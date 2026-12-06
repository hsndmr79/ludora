// Pi Network alan adi dogrulamasi: https://<site>/validation-key.txt bu fonksiyona yonlendirilir (vercel.json).
// Anahtar kodda degil, Supabase gizli degiskeninde (PI_VALIDATION_KEY) durur.
Deno.serve(() => new Response(Deno.env.get('PI_VALIDATION_KEY') ?? '', { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } }));
