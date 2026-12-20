package dev.slipa.soipos;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Matrix;
import android.graphics.pdf.PdfRenderer;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.provider.Settings;
import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Prints on a Bluetooth receipt printer (resources/js/pos-app/printer.js makes the print commands).
 * The printer is paired in the phone's own Bluetooth settings first.
 */
@CapacitorPlugin(name = "ReceiptPrinter", permissions = @Permission(alias = "bluetooth", strings = { Manifest.permission.BLUETOOTH_CONNECT }))
@SuppressLint("MissingPermission") // checked in withBluetooth()
public class ReceiptPrinterPlugin extends Plugin {

    private static final UUID SERIAL_PORT = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    /** One receipt at a time. */
    private final ExecutorService queue = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void search(PluginCall call) {
        withBluetooth(call);
    }

    @PluginMethod
    public void send(PluginCall call) {
        withBluetooth(call);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_BLUETOOTH_SETTINGS));
        call.resolve();
    }

    private void withBluetooth(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && getPermissionState("bluetooth") != PermissionState.GRANTED) {
            requestPermissionForAlias("bluetooth", call, "permissionAnswered");
        } else {
            run(call);
        }
    }

    @PermissionCallback
    private void permissionAnswered(PluginCall call) {
        if (getPermissionState("bluetooth") == PermissionState.GRANTED) run(call);
        else call.reject("Bluetooth is not allowed for SoiPOS", "denied");
    }

    private void run(PluginCall call) {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter adapter = manager == null ? null : manager.getAdapter();
        if (adapter == null) call.reject("This device has no Bluetooth", "none");
        else if (!adapter.isEnabled()) call.reject("Bluetooth is off", "off");
        else if (call.getMethodName().equals("search")) list(call, adapter);
        else queue.execute(() -> print(call, adapter));
    }

    private void list(PluginCall call, BluetoothAdapter adapter) {
        JSArray printers = new JSArray();
        JSArray others = new JSArray();
        for (BluetoothDevice device : adapter.getBondedDevices()) {
            BluetoothClass type = device.getBluetoothClass();
            boolean printer = type != null && type.getMajorDeviceClass() == BluetoothClass.Device.Major.IMAGING;
            JSObject item = new JSObject();
            item.put("id", device.getAddress());
            item.put("name", device.getName() == null ? device.getAddress() : device.getName());
            item.put("printer", printer);
            (printer ? printers : others).put(item);
        }
        for (int i = 0; i < others.length(); i++) printers.put(others.opt(i));
        JSObject result = new JSObject();
        result.put("devices", printers);
        call.resolve(result);
    }

    private void print(PluginCall call, BluetoothAdapter adapter) {
        byte[] data;
        BluetoothDevice device;
        try {
            data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            device = adapter.getRemoteDevice(call.getString("id", ""));
        } catch (IllegalArgumentException e) {
            call.reject("The printer was not found", "missing");
            return;
        }
        BluetoothSocket socket;
        try {
            socket = connect(device);
        } catch (IOException e) {
            call.reject("The printer does not answer", "missing");
            return;
        }
        try {
            OutputStream out = socket.getOutputStream();
            for (int at = 0; at < data.length; at += 1024) out.write(data, at, Math.min(1024, data.length - at));
            out.flush();
            call.resolve();
            // Closing too early cuts off what the phone has not sent yet.
            Thread.sleep(Math.min(5000, 500 + data.length / 25));
        } catch (IOException e) {
            call.reject("The printer was disconnected", "failed");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            close(socket);
        }
    }

    /** Some printers refuse the secure kind of connection. */
    private BluetoothSocket connect(BluetoothDevice device) throws IOException {
        BluetoothSocket socket = device.createRfcommSocketToServiceRecord(SERIAL_PORT);
        try {
            socket.connect();
            return socket;
        } catch (IOException first) {
            close(socket);
        }
        socket = device.createInsecureRfcommSocketToServiceRecord(SERIAL_PORT);
        try {
            socket.connect();
            return socket;
        } catch (IOException second) {
            close(socket);
            throw second;
        }
    }

    private static void close(BluetoothSocket socket) {
        try {
            socket.close();
        } catch (IOException ignored) {}
    }

    /** PDF receipts as pictures. */
    @PluginMethod
    public void pdfToImages(PluginCall call) {
        File file = null;
        try {
            file = File.createTempFile("receipt", ".pdf", getContext().getCacheDir());
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            }
            float scale = call.getFloat("dotsPerMm", 8f) * 25.4f / 72;
            JSArray images = new JSArray();
            try (
                ParcelFileDescriptor source = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
                PdfRenderer pdf = new PdfRenderer(source)
            ) {
                for (int i = 0; i < pdf.getPageCount(); i++) {
                    try (PdfRenderer.Page page = pdf.openPage(i)) {
                        Bitmap bitmap = Bitmap.createBitmap(Math.round(page.getWidth() * scale), Math.round(page.getHeight() * scale), Bitmap.Config.ARGB_8888);
                        bitmap.eraseColor(Color.WHITE);
                        Matrix matrix = new Matrix();
                        matrix.setScale(scale, scale);
                        page.render(bitmap, null, matrix, PdfRenderer.Page.RENDER_MODE_FOR_PRINT);
                        ByteArrayOutputStream png = new ByteArrayOutputStream();
                        bitmap.compress(Bitmap.CompressFormat.PNG, 100, png);
                        bitmap.recycle();
                        images.put(Base64.encodeToString(png.toByteArray(), Base64.NO_WRAP));
                    }
                }
            }
            JSObject result = new JSObject();
            result.put("images", images);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("The receipt could not be read", "failed", e);
        } finally {
            if (file != null) file.delete();
        }
    }
}
