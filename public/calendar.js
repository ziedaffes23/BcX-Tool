// Shared by browser downloads and the private calendar subscription.
const CalendarKit=(()=>{
 const stamp=ms=>new Date(ms).toISOString().replace(/[-:]/g,"").replace(/\.\d+Z$/,"Z");
 const escapeText=v=>String(v||"").replace(/\\/g,"\\\\").replace(/\r\n?|\n/g,"\\n").replace(/[,;]/g,"\\$&");
 function fold(line){
   let text="",size=0;
   for(const char of line){
     const bytes=new TextEncoder().encode(char).length;
     if(size+bytes>75){text+="\r\n ";size=1}
     text+=char;size+=bytes;
   }
   return text;
 }
 function schedule(when,duration,place){
   const start=Date.parse(when+":00+01:00");
   if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(when)||!Number.isFinite(start)||new Date(start+3600000).toISOString().slice(0,16)!==when||start<=Date.now())throw Error("Choose a future time in Tunisia.");
   if(![15,30,45,60,90,120].includes(Number(duration)))throw Error("Choose a meeting duration.");
   if(typeof place!=="string"||place.length>500||/[\r\n]/.test(place))throw Error("Check the meeting location.");
   return {start,end:start+Number(duration)*60000,place:place.trim()};
 }
 function file(events){
   const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//AIESEC Thyna//BcX Connect//EN","CALSCALE:GREGORIAN","X-WR-CALNAME:BcX Connect"];
   for(const e of events){
     lines.push("BEGIN:VEVENT","UID:"+escapeText(e.id)+"@bcx-connect-thyna.vercel.app","DTSTAMP:"+stamp(e.created||Date.now()),"DTSTART:"+stamp(e.start),"DTEND:"+stamp(e.end),"SUMMARY:"+escapeText(e.title),"LOCATION:"+escapeText(e.place),"BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:Meeting in one hour","TRIGGER:-PT1H","END:VALARM","END:VEVENT");
   }
   return [...lines,"END:VCALENDAR",""].map(fold).join("\r\n");
 }
 return {schedule,file,stamp};
})();
if(typeof module!=="undefined")module.exports=CalendarKit;

