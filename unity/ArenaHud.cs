// ArenaHud.cs — Reloj flotante que sigue la vista del jugador.
// Ponlo en un Canvas en modo World Space (escala ~0.001) con un Text hijo,
// hijo de la CenterEyeAnchor de la cámara, a ~1 m al frente y un poco abajo.
using UnityEngine;
using UnityEngine.UI;

public class ArenaHud : MonoBehaviour
{
    public Text label;
    public Color normal = Color.white;
    public Color warning = new Color(1f, 0.7f, 0.2f);
    public int warnSeconds = 60;

    private string _flash;
    private float _flashUntil;

    void Start()
    {
        var c = ArenaClient.Instance;
        if (c != null) c.onWarning.AddListener(msg => { _flash = msg; _flashUntil = Time.unscaledTime + 5f; });
    }

    void Update()
    {
        var c = ArenaClient.Instance;
        if (c == null || label == null) return;
        if (!c.InSession) { label.text = c.Status == "Conectado" ? "Esperando sesión..." : c.Status; label.color = normal; return; }

        int r = Mathf.Max(0, c.Remaining);
        string text = $"{r / 60}:{r % 60:00}";
        if (c.Paused) text += "\nEN PAUSA";
        if (Time.unscaledTime < _flashUntil) text += "\n" + _flash;
        label.text = text;
        label.color = r <= warnSeconds ? warning : normal;
    }
}
