package com.ostransport.speed;

import android.content.Context;
import android.content.SharedPreferences;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

/**
 * Toutes les 15 minutes (même appli fermée, sans services Google) : si Speed signale une heure de pointe
 * (document public rush/now) et que le chauffeur validé est hors ligne, on lui envoie une notification.
 */
public class RushWorker extends Worker {
    static final String PREFS = "speed_driver";
    static final String URL_RUSH = "https://firestore.googleapis.com/v1/projects/osgo-soueida/databases/(default)/documents/rush/now";

    public RushWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    @NonNull @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        checkUpdate(ctx, sp);
        if (!sp.getBoolean("active", false) || sp.getBoolean("online", false)) return Result.success();
        checkCall(ctx, sp);
        HttpURLConnection c = null;
        try {
            c = open("", URL_RUSH);
            if (c == null) return Result.success();
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
            JSONObject f = new JSONObject(sb.toString()).optJSONObject("fields");
            if (f == null || f.optJSONObject("at") == null) return Result.success();
            JSONObject at = f.getJSONObject("at");
            long t = at.has("integerValue") ? Long.parseLong(at.getString("integerValue")) : (long) at.optDouble("doubleValue", 0);
            long now = System.currentTimeMillis();
            if (now - t > 30 * 60_000L || t <= sp.getLong("last", 0)) return Result.success();
            sp.edit().putLong("last", t).apply();
            String lang = sp.getString("lang", "ar");
            String title = "fr".equals(lang) ? "Heure de pointe à Soueïda" : "en".equals(lang) ? "Rush hour in Sweida" : "وقت الذروة في السويداء";
            String body = "fr".equals(lang) ? "Des clients attendent un chauffeur. Passez en ligne pour gagner plus." : "en".equals(lang) ? "Clients are waiting for a driver. Go online to earn more." : "زبائن ينتظرون سائقاً. اتصل الآن لتربح أكثر.";
            Alerts.show(ctx, 7002, title, body);
        } catch (Exception e) {
            return Result.success();
        } finally { if (c != null) c.disconnect(); }
        return Result.success();
    }

    /** Service Speed d'abord (gardé 30 s par Cloudflare, accepté même quand Firebase App Check est appliqué), Firebase directement en secours ; null : aucune réponse. */
    private static HttpURLConnection open(String q, String direct) {
        for (String u : new String[] { "https://api.speedsweida.com/pub/now" + q, direct }) {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(u).openConnection();
                c.setConnectTimeout(12000); c.setReadTimeout(12000);
                if (c.getResponseCode() == 200) return c;
                c.disconnect();
            } catch (Exception e) { /* essai suivant */ }
        }
        return null;
    }

    /** L'admin a proposé une commande à ce chauffeur hors ligne (document calls/{uid}, seulement une date) : notification */
    static void checkCall(Context ctx, SharedPreferences sp) {
        String uid = sp.getString("uid", "");
        if (uid.isEmpty() || !uid.matches("[A-Za-z0-9_-]{6,64}")) return;
        HttpURLConnection c = null;
        try {
            c = open("?u=" + uid, "https://firestore.googleapis.com/v1/projects/osgo-soueida/databases/(default)/documents/calls/" + uid);
            if (c == null) return;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
            JSONObject f = new JSONObject(sb.toString()).optJSONObject("fields");
            if (f == null || f.optJSONObject("at") == null) return;
            JSONObject at = f.getJSONObject("at");
            long t = at.has("integerValue") ? Long.parseLong(at.getString("integerValue")) : (long) at.optDouble("doubleValue", 0);
            if (System.currentTimeMillis() - t > 30 * 60_000L || t <= sp.getLong("lastCall", 0)) return;
            sp.edit().putLong("lastCall", t).apply();
            String lang = sp.getString("lang", "ar");
            String title = "fr".equals(lang) ? "Une commande vous attend" : "en".equals(lang) ? "An order is waiting for you" : "طلب بانتظارك";
            String body = "fr".equals(lang) ? "Il y a beaucoup de demandes : ouvrez Speed et passez en ligne pour l'accepter." : "en".equals(lang) ? "Demand is high: open Speed and go online to accept it." : "الطلبات كثيرة: افتح Speed وابدأ العمل لقبول الطلب.";
            Alerts.show(ctx, 7003, title, body);
        } catch (Exception e) { /* réseau indisponible */ } finally { if (c != null) c.disconnect(); }
    }

    /** Nouvelle version publiée sur speedsweida.com/apk/version.json : notification une fois par version */
    static void checkUpdate(Context ctx, SharedPreferences sp) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL("https://speedsweida.com/apk/version.json?t=" + System.currentTimeMillis()).openConnection();
            c.setConnectTimeout(15000); c.setReadTimeout(15000); c.setUseCaches(false);
            if (c.getResponseCode() != 200) return;
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"))) { String l; while ((l = r.readLine()) != null) sb.append(l); }
            long v = new JSONObject(sb.toString()).optLong("v", 0);
            android.content.pm.PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
            long cur = android.os.Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
            if (v <= cur || v <= sp.getLong("updNotified", 0)) return;
            sp.edit().putLong("updNotified", v).apply();
            String lang = sp.getString("lang", "ar");
            String title = "fr".equals(lang) ? "Mise à jour de Speed disponible" : "en".equals(lang) ? "Speed update available" : "تحديث جديد لتطبيق Speed";
            String body = "fr".equals(lang) ? "Ouvrez l'appli et touchez « Mettre à jour » : pas besoin de la désinstaller." : "en".equals(lang) ? "Open the app and tap “Update”: no need to uninstall." : "افتح التطبيق واضغط «تحديث»: لا حاجة لحذفه.";
            Alerts.show(ctx, 7004, title, body);
        } catch (Exception e) { /* réseau indisponible */ } finally { if (c != null) c.disconnect(); }
    }
}
