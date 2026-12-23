#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEHIDDevice.h>
#include <BLE2902.h>
#include <BLESecurity.h>

static BLECharacteristic *mouseReport,*keyReport;
static volatile bool connected=false;
static bool held=false;
static uint32_t lastHost=0;
static uint8_t descriptor[]={
  0x05,1,9,2,0xa1,1,0x85,1,9,1,0xa1,0,5,9,0x19,1,0x29,3,0x15,0,0x25,1,0x95,3,
  0x75,1,0x81,2,0x95,1,0x75,5,0x81,1,5,1,9,0x30,9,0x31,9,0x38,0x15,0x81,
  0x25,0x7f,0x75,8,0x95,3,0x81,6,0xc0,0xc0,
  5,1,9,6,0xa1,1,0x85,2,5,7,0x19,0xe0,0x29,0xe7,0x15,0,0x25,1,0x75,1,0x95,8,0x81,2,
  0x95,1,0x75,8,0x81,1,0x95,6,0x75,8,0x15,0,0x25,0x65,5,7,0x19,0,0x29,0x65,0x81,0,0xc0
};
class Connection : public BLEServerCallbacks {
 void onConnect(BLEServer *server) override {connected=true;}
 void onDisconnect(BLEServer *server) override {connected=false;server->startAdvertising();}
};
static bool subscribed(BLECharacteristic *c){
 auto d=static_cast<BLE2902*>(c->getDescriptorByUUID(BLEUUID((uint16_t)0x2902)));
 return d && d->getNotifications();
}
static bool ready(){return connected && subscribed(mouseReport) && subscribed(keyReport);}
void setup(){
 Serial.begin(115200);Serial.setTimeout(40);
 BLEDevice::init("MirrorLink HID");
 auto server=BLEDevice::createServer();server->setCallbacks(new Connection());
 auto hid=new BLEHIDDevice(server);
 mouseReport=hid->inputReport(1);keyReport=hid->inputReport(2);
 hid->manufacturer()->setValue("MirrorLink");
 hid->hidInfo(0,2);
 auto security=new BLESecurity();
 security->setAuthenticationMode(ESP_LE_AUTH_REQ_SC_BOND);
 security->setCapability(ESP_IO_CAP_NONE);
 security->setInitEncryptionKey(ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK);
 hid->reportMap(descriptor,sizeof(descriptor));hid->startServices();
 auto adv=server->getAdvertising();
 adv->setAppearance(0x03c0);adv->addServiceUUID(hid->hidService()->getUUID());
 adv->setScanResponse(true);adv->start();hid->setBatteryLevel(100);
}
static void mouse(int x,int y,int w,int b){
 uint8_t data[]={(uint8_t)b,(uint8_t)x,(uint8_t)y,(uint8_t)w};
 mouseReport->setValue(data,4);mouseReport->notify();held=b;delay(8);
}
void loop(){
 if(held && millis()-lastHost>2500){if(ready())mouse(0,0,0,0);held=false;}
 if(!Serial.available()){delay(2);return;}
 char line[48];size_t n=Serial.readBytesUntil('\n',line,sizeof(line)-1);line[n]=0;
 if(!strcmp(line,"ML?")||!strcmp(line,"PING")){
 lastHost=millis();Serial.println(ready()?"MLHID1 READY":"MLHID1 WAIT");return;
 }
 if(!ready()||millis()-lastHost>2500)return;
 int x,y,w,b;
 if(sscanf(line,"M %d %d %d %d",&x,&y,&w,&b)==4 && x>=-127&&x<=127&&y>=-127&&y<=127&&w>=-16&&w<=16&&(b==0||b==1))mouse(x,y,w,b);
 if(sscanf(line,"K %d %d",&x,&y)==2 && x>0&&x<=101&&(y==0||y==2)){
 uint8_t keys[8]={(uint8_t)y,0,(uint8_t)x};
 keyReport->setValue(keys,8);keyReport->notify();delay(15);
 memset(keys,0,8);keyReport->setValue(keys,8);keyReport->notify();delay(8);
 }
}
