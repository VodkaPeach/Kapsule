// Illustrative Unity source for the scanner. This is not a playable scene.
public sealed class Dive {
    public void Show(dynamic hud, int count) {
        hud.Warning.text = "背包空间不足，无法拾取该物品。";
        hud.Hint.text = Localization.Get("door");
        hud.Quantity.text = $"已回收 {count} 件";
        UnityEngine.Debug.Log("仅用于调试，不应出现在屏幕上。");
        // hud.Warning.text = "已删除的草稿。";
    }
}
