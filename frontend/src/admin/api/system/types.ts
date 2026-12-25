/** 类型声明（system）—— 与请求函数分离；请求见 index.ts */

export type TableData<T> = { total: number; rows: T[]; code: number; msg: string };

export type UserVo = {
  userId: number;
  userName: string;
  nickName: string;
  phonenumber?: string;
  status: string;
  remark?: string;
  createTime?: string;
  admin?: boolean;
};

export type SysMenu = {
  menuId?: number;
  menuName: string;
  parentId?: number;
  orderNum?: number;
  path?: string;
  component?: string;
  query?: string;
  routeName?: string;
  isFrame?: number;
  isCache?: number;
  menuType: string; // M C F
  visible?: string;
  status?: string;
  perms?: string;
  icon?: string;
  children?: SysMenu[];
};

export type TreeSelect = { id: number; label: string; children?: TreeSelect[] };

export type MenuSortItem = { menuId: number; orderNum: number; parentId?: number };

export type DictType = {
  id?: number; dictName: string; dictType: string; sort?: number; status?: string; remark?: string;
};

export type DictData = {
  id?: number; dictType: string; dictLabel: string; dictValue: string; sort?: number; status?: string; remark?: string;
};

export type NoticeVo = {
  noticeId?: number; noticeTitle: string; noticeType?: string; noticeContent?: string;
  status?: string; createBy?: string; createTime?: string; remark?: string;
};

export type OperLogVo = {
  operId: number; title?: string; businessType?: string; method?: string; requestMethod?: string;
  operName?: string; operUrl?: string; operIp?: string; operParam?: string; status?: string;
  errorMsg?: string; costTime?: number; operTime?: string;
};

export type LoginLogVo = {
  infoId: number; userName?: string; ipaddr?: string; browser?: string; os?: string;
  status?: string; msg?: string; loginTime?: string;
};

export type StorageConfig = {
  storageId?: number;
  storageName: string;
  provider?: string;
  endpoint?: string;
  region?: string;
  bucketName?: string;
  publicRead?: boolean;
  presignExpireMinutes?: number;
  pathStyle?: boolean;
  publicBaseUrl?: string;
  objectPrefix?: string;
  accessKey?: string;
  secretKey?: string;
  isActive?: boolean;
  hasSecret?: boolean;
  localPath?: string;
  remark?: string;
  createTime?: string;
};

export type StorageActiveInfo = {
  configured: boolean;
  storageId?: number;
  storageName?: string;
  provider?: string;
  bucketName?: string;
  endpoint?: string;
  publicRead?: boolean;
  presignExpireMinutes?: number;
  localRoot?: string | null;
  localPath?: string | null;
  message?: string;
};

export type StorageTestResult = {
  ok?: boolean;
  message?: string;
  latencyMs?: number;
  storageName?: string;
  provider?: string;
  path?: string;
  endpoint?: string;
  bucket?: string;
};

export type OssVo = {
  ossId: number;
  fileName?: string;
  originalName?: string;
  fileSuffix?: string;
  url?: string;
  urlType?: 'local' | 'public' | 'presign' | string;
  provider?: string;
  presignExpireMinutes?: number;
  bucket?: string;
  size?: number;
  contentType?: string;
  storageName?: string;
  createBy?: string;
  createTime?: string;
};

export type JobVo = {
  jobId?: number; jobName: string; jobGroup?: string; invokeTarget: string;
  cronExpression: string; status?: string; remark?: string; running?: boolean; createTime?: string;
};

export type JobLogVo = {
  jobLogId: number; jobId?: number; jobName?: string; invokeTarget?: string;
  jobMessage?: string; status?: string; exceptionInfo?: string; startTime?: string; stopTime?: string;
};
