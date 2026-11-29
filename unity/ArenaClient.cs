// ArenaClient.cs — Cliente para Meta Quest (Unity 2022.3+ / Unity 6).
// Conecta el visor al servidor de la arena, obedece sus órdenes (cargar juego,
// lobby, pausa, fin de tiempo) y muestra el tiempo restante.
//
// Uso:
//  1. Crea una escena "Lobby" (la primera del Build) con un GameObject vacío y agrégale este script.
//  2. Pon la IP del servidor en "serverUrl" (ej. ws://192.168.1.10:8080).
//  3. Cada juego del catálogo es una escena cuyo nombre coincide con el campo "Escena Unity" del panel.
//  4. En Android: Player Settings > Internet Access = Require, y permite tráfico sin TLS en la LAN.
using System;
using System.Collections;
using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.SceneManagement;

[Serializable]
public class ArenaMessage
{
    public string type;
    public string sessionId;
    public string customer;
    public string gameId;
    public string gameName;
    public string scene;
    public string message;
    public string reason;
    public int seconds;
    public int remaining;
    public int segRemaining;
    public int totalSeconds;
}

public class ArenaClient : MonoBehaviour
{
    public static ArenaClient Instance { get; private set; }

    [Header("Servidor")]
    [Tooltip("ws://IP-DEL-SERVIDOR:8080")]
    public string serverUrl = "ws://192.168.1.10:8080";
    [Tooltip("Debe coincidir con HEADSET_KEY del servidor (vacío si no se usa)")]
    public string headsetKey = "";
    [Tooltip("Vacío = se genera y guarda uno por visor (QUEST-xxxx)")]
    public string headsetId = "";

    [Header("Escenas")]
    public string lobbyScene = "Lobby";
    public string endScene = "Lobby"; // pantalla de "¡Gracias por jugar!"

    [Header("Eventos (para tu HUD / juego)")]
    public UnityEvent<int> onTimeRemaining;   // segundos restantes de la sesión
    public UnityEvent<string> onWarning;      // ej. "Queda 1 min"
    public UnityEvent<bool> onPaused;
    public UnityEvent onSessionEnded;

    public int Remaining { get; private set; }
    public int SegmentRemaining { get; private set; }
    public bool InSession { get; private set; }
    public bool Paused { get; private set; }
    public string Status { get; private set; } = "Conectando...";

    private ClientWebSocket _ws;
    private CancellationTokenSource _cts;
    private readonly ConcurrentQueue<string> _inbox = new ConcurrentQueue<string>();

    void Awake()
    {
        if (Instance != null) { Destroy(gameObject); return; }
        Instance = this;
        DontDestroyOnLoad(gameObject);

        if (string.IsNullOrEmpty(headsetId))
        {
            headsetId = PlayerPrefs.GetString("arena_headset_id", "");
            if (string.IsNullOrEmpty(headsetId))
            {
                headsetId = "QUEST-" + Guid.NewGuid().ToString("N").Substring(0, 4).ToUpper();
                PlayerPrefs.SetString("arena_headset_id", headsetId);
            }
        }
        _cts = new CancellationTokenSource();
        _ = ConnectLoop(_cts.Token);
        StartCoroutine(StatusLoop());
    }

    void OnDestroy()
    {
        if (Instance != this) return;
        _cts?.Cancel();
        _ws?.Dispose();
        Time.timeScale = 1f;
    }

    // ---------- red (hilo de fondo) ----------
    private async Task ConnectLoop(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            try
            {
                _ws = new ClientWebSocket();
                var url = $"{serverUrl}/ws/headset?id={Uri.EscapeDataString(headsetId)}";
                if (!string.IsNullOrEmpty(headsetKey)) url += $"&key={Uri.EscapeDataString(headsetKey)}";
                await _ws.ConnectAsync(new Uri(url), ct);
                Status = "Conectado";
                await SendAsync($"{{\"type\":\"hello\",\"name\":\"{headsetId}\",\"battery\":{Battery()}}}");

                var buffer = new byte[8192];
                var sb = new StringBuilder();
                while (_ws.State == WebSocketState.Open && !ct.IsCancellationRequested)
                {
                    var res = await _ws.ReceiveAsync(new ArraySegment<byte>(buffer), ct);
                    if (res.MessageType == WebSocketMessageType.Close) break;
                    sb.Append(Encoding.UTF8.GetString(buffer, 0, res.Count));
                    if (res.EndOfMessage) { _inbox.Enqueue(sb.ToString()); sb.Clear(); }
                }
            }
            catch (Exception e) when (!(e is OperationCanceledException))
            {
                Debug.LogWarning($"[Arena] {e.Message}");
            }
            Status = "Sin conexión, reintentando...";
            // Si se cae el WiFi el juego sigue; al reconectar el servidor reenvía el estado.
            try { await Task.Delay(3000, ct); } catch { }
        }
    }

    private async Task SendAsync(string json)
    {
        if (_ws == null || _ws.State != WebSocketState.Open) return;
        var bytes = Encoding.UTF8.GetBytes(json);
        await _ws.SendAsync(new ArraySegment<byte>(bytes), WebSocketMessageType.Text, true, CancellationToken.None);
    }

    private static int Battery() => Mathf.RoundToInt(Mathf.Clamp01(SystemInfo.batteryLevel) * 100);

    private IEnumerator StatusLoop()
    {
        var wait = new WaitForSecondsRealtime(15);
        while (true)
        {
            yield return wait;
            _ = SendAsync($"{{\"type\":\"status\",\"battery\":{Battery()},\"scene\":\"{SceneManager.GetActiveScene().name}\"}}");
        }
    }

    // ---------- órdenes del servidor (hilo principal) ----------
    void Update()
    {
        while (_inbox.TryDequeue(out var raw))
        {
            ArenaMessage m;
            try { m = JsonUtility.FromJson<ArenaMessage>(raw); } catch { continue; }
            Handle(m);
        }
    }

    private void Handle(ArenaMessage m)
    {
        switch (m.type)
        {
            case "idle":
                InSession = false;
                LoadIfNeeded(lobbyScene);
                break;
            case "assign":
                InSession = true;
                Remaining = m.totalSeconds;
                break;
            case "launch":
                InSession = true;
                SegmentRemaining = m.seconds;
                LoadIfNeeded(string.IsNullOrEmpty(m.scene) ? m.gameId : m.scene);
                break;
            case "lobby":
                SegmentRemaining = m.seconds;
                LoadIfNeeded(lobbyScene);
                break;
            case "time":
                Remaining = m.remaining;
                SegmentRemaining = m.segRemaining;
                onTimeRemaining?.Invoke(Remaining);
                break;
            case "warn":
                onWarning?.Invoke(m.message);
                Vibrate(0.3f);
                break;
            case "pause":
                SetPaused(true);
                break;
            case "resume":
                SetPaused(false);
                break;
            case "end":
                SetPaused(false);
                InSession = false;
                Remaining = 0;
                onSessionEnded?.Invoke();
                LoadIfNeeded(endScene);
                break;
            case "identify":
                Vibrate(1f);
                break;
        }
    }

    private void SetPaused(bool paused)
    {
        Paused = paused;
        Time.timeScale = paused ? 0f : 1f;
        AudioListener.pause = paused;
        onPaused?.Invoke(paused);
    }

    private void LoadIfNeeded(string scene)
    {
        if (SceneManager.GetActiveScene().name == scene) return;
        if (Application.CanStreamedLevelBeLoaded(scene)) SceneManager.LoadSceneAsync(scene);
        else Debug.LogError($"[Arena] La escena '{scene}' no está en Build Settings");
    }

    private void Vibrate(float seconds)
    {
        // Requiere Meta XR Core SDK. Si no lo usas, borra estas líneas.
#if OCULUS_XR_SDK || META_XR_SDK_CORE || USING_XR_SDK_OCULUS
        OVRInput.SetControllerVibration(1, 1, OVRInput.Controller.Touch);
        StartCoroutine(StopVibration(seconds));
#endif
    }

    private IEnumerator StopVibration(float seconds)
    {
        yield return new WaitForSecondsRealtime(seconds);
#if OCULUS_XR_SDK || META_XR_SDK_CORE || USING_XR_SDK_OCULUS
        OVRInput.SetControllerVibration(0, 0, OVRInput.Controller.Touch);
#endif
    }
}
