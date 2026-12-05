package app.ridelog.android;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Share cards from the web page: a WebView ignores <a download> and has no Web Share, so the page hands the PNG
 * (base64) to these two methods instead. save() puts it in the gallery under Pictures/RideLog; share() opens
 * Android's share sheet (Instagram, WhatsApp...).
 */
@CapacitorPlugin(name = "RideLogMedia")
public class MediaPlugin extends Plugin {

    @PluginMethod
    public void save(PluginCall call) {
        String data = call.getString("data"), name = call.getString("name", "ridelog.png");
        if (data == null) { call.reject("No image"); return; }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) { call.reject("Saving needs Android 10 or newer", "UNSUPPORTED"); return; }
        ContentResolver cr = getContext().getContentResolver();
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, name);
        v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
        v.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/RideLog");
        v.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        if (uri == null) { call.reject("Couldn't create the image in the gallery"); return; }
        try (OutputStream out = cr.openOutputStream(uri)) {
            if (out == null) throw new Exception("No output stream");
            out.write(Base64.decode(data, Base64.DEFAULT));
        } catch (Exception e) {
            cr.delete(uri, null, null);
            call.reject("Couldn't save the image: " + e.getMessage());
            return;
        }
        v.clear();
        v.put(MediaStore.Images.Media.IS_PENDING, 0);
        cr.update(uri, v, null, null);
        JSObject ret = new JSObject();
        ret.put("uri", uri.toString());
        call.resolve(ret);
    }

    @PluginMethod
    public void share(PluginCall call) {
        String data = call.getString("data"), name = call.getString("name", "ridelog.png"), title = call.getString("title", "RideLog");
        if (data == null) { call.reject("No image"); return; }
        try {
            File dir = new File(getContext().getCacheDir(), "share");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("No cache folder");
            File f = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(f)) { out.write(Base64.decode(data, Base64.DEFAULT)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, title);
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't open sharing: " + e.getMessage());
        }
    }
}
