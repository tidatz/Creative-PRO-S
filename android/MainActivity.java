package tz.digitalelites.community;
import android.app.Activity;
import android.os.Bundle;
import android.webkit.*;
import android.view.*;
import android.graphics.Color;
import java.io.*;
public class MainActivity extends Activity {
 private boolean prompting=false, locked=false, foreground=false;
 private android.os.CancellationSignal authSignal;
 private int authenticators(){
   return android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG |
          android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL;
 }
 private boolean availableLock(){
   if(android.os.Build.VERSION.SDK_INT<30)return false;
   android.hardware.biometrics.BiometricManager manager=getSystemService(android.hardware.biometrics.BiometricManager.class);
   return manager!=null && manager.canAuthenticate(authenticators())==android.hardware.biometrics.BiometricManager.BIOMETRIC_SUCCESS;
 }
 private boolean enabledLock(){return getSharedPreferences("guard",MODE_PRIVATE).getBoolean("enabled",false);}
 private static final String HOME="https://digital-elites.vercel.app/";
 private static final String AUTH="zyybqocqndpqbqeqhnto.supabase.co";
 private static boolean appPage(String url){
   return HOME.equals(url) || (url!=null && url.startsWith(HOME+"?build=")
     && url.substring((HOME+"?build=").length()).matches("[a-f0-9-]{36}"));
 }
 private static boolean origin(android.net.Uri uri,String host){
   return "https".equals(uri.getScheme()) && host.equals(uri.getEncodedAuthority());
 }
 // Only publish lock state. The WebView exposes no Java objects to web scripts.
 private void syncGuard(){
   if(!ready || !appPage(web.getUrl()) || android.os.Build.VERSION.SDK_INT<30)return;
   web.evaluateJavascript("window.DeviceGuard={available:()=>"+availableLock()+",enabled:()=>"+enabledLock()+
     ",toggle:()=>location.assign('tz.digitalelites.community://guard/toggle')};window.guardUpdated && window.guardUpdated()",null);
 }
 private String shareId;
 private boolean requesting;
 private android.content.Intent grant;
 private static java.lang.ref.WeakReference<MainActivity> owner=new java.lang.ref.WeakReference<>(null);
 private void beginShare(String id){
  if(shareId!=null || requesting)return;
  shareId=id;requesting=true;
  try{
   android.media.projection.MediaProjectionManager pm=getSystemService(android.media.projection.MediaProjectionManager.class);
   startActivityForResult(pm.createScreenCaptureIntent(),37);
  }catch(RuntimeException ex){requesting=false;endShare();}
 }
 private void launchShare(){
  if(grant==null || shareId==null || !foreground || locked || !ready)return;
  android.content.Intent token=grant;grant=null;
  owner=new java.lang.ref.WeakReference<>(this);
  try{
   startForegroundService(new android.content.Intent(this,Projection.class)
     .putExtra("id",shareId).putExtra("token",token));
  }catch(RuntimeException ex){endShare();}
 }
 private void endShare(){
  if(shareId==null)return;
  String id=shareId;shareId=null;grant=null;
  if(owner.get()==this){owner.clear();stopService(new android.content.Intent(this,Projection.class));}
  if(ready && appPage(web.getUrl()))web.evaluateJavascript(
   "window.dispatchEvent(new CustomEvent('de-projection',{detail:{id:'"+id+"'}}))",null);
  if(!foreground)web.evaluateJavascript("window.dispatchEvent(new Event('de-background'))",null);
 }
 @Override protected void onDestroy(){endShare();super.onDestroy();}
 public static class Projection extends android.app.Service {
  private android.media.projection.MediaProjection projection;
  private android.hardware.display.VirtualDisplay display;
  private android.media.ImageReader reader;
  private android.os.HandlerThread worker;
  private final android.os.Handler main=new android.os.Handler(android.os.Looper.getMainLooper());
  private String id;
  private volatile boolean sending;
  private long last;
  private final Runnable timeout=this::stopSelf;
  private final android.content.BroadcastReceiver monitor=new android.content.BroadcastReceiver(){
   public void onReceive(android.content.Context context,android.content.Intent i){stopSelf();}
  };
  @Override public android.os.IBinder onBind(android.content.Intent i){return null;}
  @Override public void onCreate(){
   super.onCreate();
   registerReceiver(monitor,new android.content.IntentFilter(android.content.Intent.ACTION_SCREEN_OFF));
  }
  @Override public int onStartCommand(android.content.Intent i,int flags,int start){
   if(i==null || "stop".equals(i.getAction())){stopSelf();return START_NOT_STICKY;}
   id=i.getStringExtra("id");
   MainActivity a=owner.get();
   if(a==null || id==null || !id.equals(a.shareId) || projection!=null){stopSelf();return START_NOT_STICKY;}
   try{
    String channel="group_share";
    getSystemService(android.app.NotificationManager.class).createNotificationChannel(
      new android.app.NotificationChannel(channel,"Screen sharing",android.app.NotificationManager.IMPORTANCE_LOW));
    android.app.PendingIntent stop=android.app.PendingIntent.getService(this,0,
      new android.content.Intent(this,Projection.class).setAction("stop"),android.app.PendingIntent.FLAG_IMMUTABLE);
    android.app.Notification n=new android.app.Notification.Builder(this,channel)
     .setSmallIcon(android.R.drawable.ic_menu_share).setContentTitle("Digital Elites Live")
     .setContentText("Unashiriki skrini na kundi • Gusa kusitisha")
     .setOngoing(true).setContentIntent(stop).addAction(android.R.drawable.ic_delete,"Acha kushiriki",stop).build();
    if(android.os.Build.VERSION.SDK_INT>=29){
     int types=android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION;
     if(android.os.Build.VERSION.SDK_INT>=30)types|=android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
     startForeground(37,n,types);
    }else startForeground(37,n);
    android.content.Intent token=i.getParcelableExtra("token");
    projection=getSystemService(android.media.projection.MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK,token);
    projection.registerCallback(new android.media.projection.MediaProjection.Callback(){
     @Override public void onStop(){stopSelf();}
    },main);
    android.util.DisplayMetrics metrics=getResources().getDisplayMetrics();
    float scale=Math.min(1f,960f/Math.max(metrics.widthPixels,metrics.heightPixels));
    int w=Math.max(2,2*Math.round(metrics.widthPixels*scale/2));
    int h=Math.max(2,2*Math.round(metrics.heightPixels*scale/2));
    reader=android.media.ImageReader.newInstance(w,h,android.graphics.PixelFormat.RGBA_8888,3);
    worker=new android.os.HandlerThread("de-share");worker.start();
    reader.setOnImageAvailableListener(this::image,new android.os.Handler(worker.getLooper()));
    display=projection.createVirtualDisplay("Digital Elites Live",w,h,metrics.densityDpi,
      android.hardware.display.DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,reader.getSurface(),null,main);
    main.postDelayed(timeout,20000);
   }catch(RuntimeException ex){stopSelf();}
   return START_NOT_STICKY;
  }
  private void image(android.media.ImageReader source){
   try(android.media.Image frame=source.acquireLatestImage()){
    long now=android.os.SystemClock.elapsedRealtime();
    if(frame==null||sending||now-last<165)return;
    sending=true;last=now;
    android.media.Image.Plane plane=frame.getPlanes()[0];
    int w=frame.getWidth(),h=frame.getHeight(),stride=plane.getRowStride();
    java.nio.ByteBuffer src=plane.getBuffer(),pixels=java.nio.ByteBuffer.allocate(w*h*4);
    for(int row=0;row<h;row++){
     src.limit(row*stride+w*4);src.position(row*stride);pixels.put(src);
    }
    pixels.rewind();
    android.graphics.Bitmap bmp=android.graphics.Bitmap.createBitmap(w,h,android.graphics.Bitmap.Config.ARGB_8888);
    bmp.copyPixelsFromBuffer(pixels);
    ByteArrayOutputStream out=new ByteArrayOutputStream();
    bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG,67,out);bmp.recycle();
    String jpeg=android.util.Base64.encodeToString(out.toByteArray(),android.util.Base64.NO_WRAP);
    main.post(()->{
     MainActivity a=owner.get();
     if(a==null||!id.equals(a.shareId)||!a.ready||a.locked||!appPage(a.web.getUrl())){stopSelf();return;}
     a.web.evaluateJavascript("window.dispatchEvent(new CustomEvent('de-projection',{detail:{id:'"+id+"',jpeg:'"+jpeg+"'}}))",ok->{
      sending=false;
      main.removeCallbacks(timeout);
      if(projection!=null)main.postDelayed(timeout,18000);
     });
    });
   }catch(RuntimeException ex){stopSelf();}
  }
  @Override public void onDestroy(){
   unregisterReceiver(monitor);
   main.removeCallbacksAndMessages(null);
   if(display!=null)display.release();
   if(reader!=null)reader.close();
   if(worker!=null)worker.quitSafely();
   if(projection!=null){projection.stop();projection=null;}
   MainActivity a=owner.get();
   if(a!=null && id!=null && id.equals(a.shareId))a.endShare();
   super.onDestroy();
  }
 }
 private boolean failed;
 private android.widget.Button retry;
 private void showRetry(){
   if(failed)return;
   failed=true;ready=false;
   web.setVisibility(View.INVISIBLE);
   retry.setVisibility(View.VISIBLE);
 }
 private void unlock(boolean toggle){
  if(android.os.Build.VERSION.SDK_INT<30 || prompting || !foreground)return;
  if(!availableLock()){
   android.widget.Toast.makeText(this,"Check Android screen lock / Kagua kufuli la simu",android.widget.Toast.LENGTH_LONG).show();
   if(locked) finish();
   return;
  }
  final android.os.CancellationSignal signal=new android.os.CancellationSignal();
  authSignal=signal;
  prompting=true;
  new android.hardware.biometrics.BiometricPrompt.Builder(this)
    .setTitle("Digital Elites")
    .setSubtitle(toggle?(enabledLock()?"Disable app lock / Zima kufuli":"Enable app lock / Washa kufuli"):"Unlock / Fungua")
    .setAllowedAuthenticators(authenticators())
    .build().authenticate(signal,getMainExecutor(),new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback(){
      public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult result){
       if(signal!=authSignal || isFinishing() || isDestroyed())return;
       authSignal=null;
       prompting=false;
       if(!foreground){locked=enabledLock();return;}
       locked=false;
       if(toggle)getSharedPreferences("guard",MODE_PRIVATE).edit().putBoolean("enabled",!enabledLock()).commit();
       deliver();launchShare();
       if(!failed)web.setVisibility(View.VISIBLE);
       if(enabledLock())getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
       else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
       syncGuard();
      }
      public void onAuthenticationError(int err,CharSequence message){
       if(signal!=authSignal || isFinishing() || isDestroyed())return;
       authSignal=null;
       prompting=false;
       android.widget.Toast.makeText(MainActivity.this,message,android.widget.Toast.LENGTH_SHORT).show();
       if(locked)finish();
      }
    });
 }
 protected void onStop(){
  foreground=false;
  if(enabledLock() && !requesting)endShare();
  if(pendingMedia!=null){pendingMedia.deny();pendingMedia=null;}
  if(shareId==null)web.evaluateJavascript("window.dispatchEvent(new Event('de-background'))",null);
  if(authSignal!=null){
    android.os.CancellationSignal previous=authSignal;
    authSignal=null;prompting=false;previous.cancel();
  }
  if(enabledLock()){
   locked=true;closeVideo();web.setVisibility(View.INVISIBLE);
   web.evaluateJavascript("document.querySelectorAll('video').forEach(v=>v.pause())",null);
  }
  super.onStop();
 }
 protected void onResume(){
  super.onResume();
  foreground=true;
  if(locked)unlock(false);else launchShare();
 }
 private PermissionRequest pendingMedia;
 private boolean trusted(PermissionRequest request){
  return foreground && ready && !locked && appPage(web.getUrl())
    && "https".equals(request.getOrigin().getScheme()) && "digital-elites.vercel.app".equals(request.getOrigin().getHost())
    && request.getOrigin().getPort()==-1;
 }
 private void mediaPermission(PermissionRequest request,boolean ask){
  if(!trusted(request)||pendingMedia!=null){request.deny();return;}
  java.util.ArrayList<String> missing=new java.util.ArrayList<>();
  for(String resource:request.getResources()){
   String permission;
   if(PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource))permission=android.Manifest.permission.RECORD_AUDIO;
   else if(PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource))permission=android.Manifest.permission.CAMERA;
   else {request.deny();return;}
   if(checkSelfPermission(permission)!=android.content.pm.PackageManager.PERMISSION_GRANTED)missing.add(permission);
  }
  if(missing.isEmpty())request.grant(request.getResources());
  else if(ask){pendingMedia=request;requestPermissions(missing.toArray(new String[0]),36);}
  else request.deny();
 }
 @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
  super.onRequestPermissionsResult(code,permissions,results);
  if(code==36&&pendingMedia!=null){
   PermissionRequest current=pendingMedia;pendingMedia=null;mediaPermission(current,false);
  }
 }
 WebView web;
 View expanded; WebChromeClient.CustomViewCallback exitVideo;
 ValueCallback<android.net.Uri[]> chooser;
 protected void onActivityResult(int request,int result,android.content.Intent data){
  super.onActivityResult(request,result,data);
  if(request==37){
   requesting=false;
   if(result!=RESULT_OK || data==null || shareId==null || !ready || !appPage(web.getUrl()))endShare();
   else {grant=data;launchShare();}
   return;
  }
  if(request!=35 || chooser==null)return;
  android.net.Uri uri=result==RESULT_OK && data!=null?data.getData():null;
  chooser.onReceiveValue(uri!=null && "content".equals(uri.getScheme())?new android.net.Uri[]{uri}:null);
  chooser=null;
 }
 boolean ready;
 String pending;
 private void receive(android.content.Intent intent){
  android.net.Uri u=intent.getData();
  if(u==null||!"tz.digitalelites.community".equals(u.getScheme())||!"auth".equals(u.getHost())||!"/callback".equals(u.getPath()))return;
  String code=u.getQueryParameter("code");
  if(code!=null && code.matches("[a-zA-Z0-9_-]{16,256}")){pending=code;deliver();}
 }
 private void deliver(){
  if(ready && !locked && pending!=null && appPage(web.getUrl())){
   web.evaluateJavascript("window.receiveCode('"+pending+"')",null);pending=null;
  }
 }
 protected void onNewIntent(android.content.Intent i){super.onNewIntent(i);receive(i);}
 public void onCreate(Bundle state){
  super.onCreate(state);
  web=new WebView(this);android.widget.FrameLayout root=new android.widget.FrameLayout(this);root.addView(web);
  getWindow().setStatusBarColor(Color.rgb(9,9,11));
  getWindow().setNavigationBarColor(Color.rgb(9,9,11));
  getWindow().getDecorView().setSystemUiVisibility(0);
  if(android.os.Build.VERSION.SDK_INT>=35){
   root.setOnApplyWindowInsetsListener((v,insets)->{
    android.graphics.Insets p=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
    v.setPadding(p.left,p.top,p.right,p.bottom);
    return WindowInsets.CONSUMED;
   });
  }
  retry=new android.widget.Button(this);
  retry.setText("Imeshindikana kupakia • Gusa kujaribu tena");
  retry.setVisibility(View.GONE);
  root.addView(retry,new android.widget.FrameLayout.LayoutParams(-2,-2,Gravity.CENTER));
  retry.setOnClickListener(v->{
    if(locked || !foreground)return;
    failed=false;retry.setVisibility(View.GONE);web.setVisibility(View.VISIBLE);web.loadUrl(HOME);
  });
  WebSettings s=web.getSettings();
  s.setUserAgentString(s.getUserAgentString()+" DigitalElitesAndroid/18");
  s.setMediaPlaybackRequiresUserGesture(false);
  s.setCacheMode(WebSettings.LOAD_NO_CACHE);
  s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setSafeBrowsingEnabled(true);
  s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);
  web.setWebChromeClient(new WebChromeClient(){
  @Override public void onPermissionRequest(PermissionRequest request){mediaPermission(request,true);}
  @Override public void onPermissionRequestCanceled(PermissionRequest request){if(request==pendingMedia)pendingMedia=null;}
  public void onShowCustomView(View view,CustomViewCallback callback){
   if(locked||expanded!=null){callback.onCustomViewHidden();return;}
   expanded=view;exitVideo=callback;
   root.addView(view,new android.widget.FrameLayout.LayoutParams(-1,-1));web.setVisibility(View.GONE);
  }
  public void onHideCustomView(){closeVideo();}
  public boolean onShowFileChooser(WebView v,ValueCallback<android.net.Uri[]> callback,FileChooserParams params){
   if(!ready || !foreground || locked || !appPage(v.getUrl()))return false;
   if(chooser!=null)chooser.onReceiveValue(null);
   chooser=callback;
   android.content.Intent i=new android.content.Intent(android.content.Intent.ACTION_OPEN_DOCUMENT);
   i.addCategory(android.content.Intent.CATEGORY_OPENABLE);
   i.setType("*/*");i.putExtra(android.content.Intent.EXTRA_MIME_TYPES,params.getAcceptTypes());
   try{startActivityForResult(i,35);}catch(android.content.ActivityNotFoundException ex){callback.onReceiveValue(null);chooser=null;}
   return true;
  }
 });
  web.setWebViewClient(new WebViewClient(){
   @Override public void onPageStarted(WebView v,String url,android.graphics.Bitmap image){
    ready=false;endShare();
    if(!appPage(url)){v.stopLoading();showRetry();}
   }
   @Override public void onPageFinished(WebView v,String url){
    if(failed || !appPage(url) || !url.equals(v.getUrl()))return;
    v.evaluateJavascript("typeof window.goBack==='function' && typeof window.receiveCode==='function'",ok->{
      if(failed || !url.equals(v.getUrl()))return;
      if(!"true".equals(ok)){showRetry();return;}
      ready=true;syncGuard();deliver();
    });
   }
   @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError err){
    if(req.isForMainFrame())showRetry();
   }
   @Override public void onReceivedHttpError(WebView v,WebResourceRequest req,WebResourceResponse res){
    if(req.isForMainFrame())showRetry();
   }
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
    if(!req.isForMainFrame())return true;
    android.net.Uri u=req.getUrl();
    if(appPage(u.toString()))return false;
    if(shareId!=null && u.toString().equals("tz.digitalelites.community://share/stop/"+shareId)){endShare();return true;}
    if(!ready || locked || !foreground || !appPage(v.getUrl()))return true;
    if(req.hasGesture() && u.toString().matches("tz[.]digitalelites[.]community://share/start/[a-f0-9-]{36}")){
     beginShare(u.getLastPathSegment());return true;
    }
    if(req.hasGesture() && "tz.digitalelites.community://guard/toggle".equals(u.toString())){
     unlock(true);return true;
    }
    if("https".equals(u.getScheme()) && (req.hasGesture() ||
       (origin(u,AUTH) && "/auth/v1/authorize".equals(u.getPath())))){
     try{startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW,u));}
     catch(android.content.ActivityNotFoundException e){android.widget.Toast.makeText(v.getContext(),"Hakuna kivinjari",0).show();}
    }
    return true;
   }
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
    android.net.Uri u=req.getUrl();
    if(req.isForMainFrame()?appPage(u.toString()):(origin(u,"digital-elites.vercel.app")||origin(u,AUTH)))return null;
    return new WebResourceResponse("text/plain","UTF-8",null);
   }
  });
  if(android.os.Build.VERSION.SDK_INT>=30){
    if(enabledLock()){locked=true;web.setVisibility(View.INVISIBLE);getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);}
  }
  setContentView(root);receive(getIntent());web.loadUrl(HOME);
 }
 private void closeVideo(){
  if(expanded==null)return;
  ((ViewGroup)expanded.getParent()).removeView(expanded);expanded=null;
  web.setVisibility(locked?View.INVISIBLE:View.VISIBLE);exitVideo.onCustomViewHidden();
 }
 public void onBackPressed(){if(expanded!=null){closeVideo();return;}web.evaluateJavascript("window.goBack && window.goBack()",r->{if(!"true".equals(r))finish();});}
}
