self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 const msg=event.data?.json()||{};
 event.waitUntil(self.registration.showNotification(msg.title||"BcX Connect",{
 body:msg.body,tag:msg.tag,icon:"/icon192.png?v=arms10",data:{partner:msg.partner},timestamp:Date.now()
 }));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const url=new URL("/",self.location.origin);
 if(event.notification.data?.partner)url.searchParams.set("reminder",event.notification.data.partner);
 event.waitUntil(self.clients.openWindow(url.href));
});
