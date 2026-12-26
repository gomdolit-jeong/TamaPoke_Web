using Microsoft.AspNetCore.Components.Web;
using Microsoft.AspNetCore.Components.WebAssembly.Hosting;
using Microsoft.JSInterop;
using TamaPoke.Web;
using TamaPoke.Web.Game;
using TamaPoke.Web.Sprites;
using TamaPoke.Web.Utils;

var builder = WebAssemblyHostBuilder.CreateDefault(args);
builder.RootComponents.Add<App>("#app");
builder.RootComponents.Add<HeadOutlet>("head::after");

builder.Services.AddScoped(sp => new HttpClient { BaseAddress = new Uri(builder.HostEnvironment.BaseAddress) });

builder.Services.AddScoped<Loc>();
builder.Services.AddScoped<SaveStore>();
builder.Services.AddScoped<CloudSave>();
builder.Services.AddScoped<ArenaService>();
builder.Services.AddScoped<SurvivalService>();
builder.Services.AddScoped<DefenseService>();
builder.Services.AddScoped<SoundPlayer>();
builder.Services.AddScoped<SpriteLoader>();
builder.Services.AddScoped<PokemonDex>();
builder.Services.AddScoped<SkillDex>();
builder.Services.AddScoped<MegaDex>();

var host = builder.Build();

// app.js와 도트 그림 글꼴도 이 빌드의 것으로 읽습니다.
// index.html에 적어 두면, 브라우저가 보관해 둔 예전 index.html이 예전 것을 불러서 새 화면에 옛 그림이 섞입니다.
var js = host.Services.GetRequiredService<IJSRuntime>();
await js.InvokeVoidAsync("import", BuildInfo.Versioned("./js/app.js"));
await js.InvokeVoidAsync("tamaPoke.loadIconFont", BuildInfo.Versioned("ui/icons.ttf"));

await Task.WhenAll(
    host.Services.GetRequiredService<Loc>().InitializeAsync(),
    host.Services.GetRequiredService<PokemonDex>().InitializeAsync(),
    host.Services.GetRequiredService<SkillDex>().InitializeAsync(),
    host.Services.GetRequiredService<MegaDex>().InitializeAsync());
await host.RunAsync();
