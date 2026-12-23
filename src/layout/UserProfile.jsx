import {Button, Form, Input, message, Skeleton, Typography} from 'antd';
import {useEffect, useRef, useState} from "react";
import {ProCard} from "@ant-design/pro-components";
import {getUserInfoApi, updateUserApi} from "../api/userApi.jsx";
import {useTranslation} from "react-i18next";
import {http} from "../utils/http";

const TotpSetting = () => {
    const [status, setStatus] = useState({enabled: false, pending: false});
    const [setupData, setSetupData] = useState(null);
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);

    const load = () => {
        http.get('/api/totp/status')
            .then(resp => {
                const body = resp?.data || {};
                if (body.code === 200 && body.data) {
                    setStatus(body.data);
                }
            })
            .catch(() => {});
    };

    useEffect(() => {
        load();
    }, []);

    const fieldStyle = {
        width: 160,
        height: 32,
        padding: '0 8px',
        borderRadius: 6,
        border: '1px solid rgba(127,127,127,.45)',
        background: 'transparent',
        color: 'inherit',
        font: 'inherit',
    };

    const copyFallback = (text) => {
        const el = document.createElement('textarea');
        el.value = text;
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        try {
            document.execCommand('copy');
            message.success('已复制');
        } catch {
            message.error('复制失败，请手动选择复制');
        }
        el.remove();
    };

    const copy = (text) => {
        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(text)
                .then(() => message.success('已复制'))
                .catch(() => copyFallback(text));
        } else {
            copyFallback(text);
        }
    };

    const startSetup = () => {
        if (busy) return;
        setBusy(true);
        http.post('/api/totp/setup', {})
            .then(resp => {
                const body = resp?.data || {};
                if (body.code === 200 && body.data) {
                    setSetupData(body.data);
                    setCode('');
                    message.success('已生成 TOTP 绑定密钥，请添加到验证器 App');
                } else {
                    message.error(body.msg || '生成 TOTP 密钥失败');
                }
            })
            .catch(() => message.error('生成 TOTP 密钥失败'))
            .finally(() => setBusy(false));
    };

    const enable = () => {
        if (busy) return;
        const v = code.trim();
        if (!/^\d{6}$/.test(v)) {
            message.warning('请输入 6 位数字 TOTP 验证码');
            return;
        }
        setBusy(true);
        http.post('/api/totp/enable', {code: v})
            .then(resp => {
                const body = resp?.data || {};
                if (body.code === 200) {
                    message.success('TOTP 已启用');
                    setSetupData(null);
                    setCode('');
                    load();
                } else {
                    message.error(body.msg || '启用 TOTP 失败');
                }
            })
            .catch(() => message.error('启用 TOTP 失败'))
            .finally(() => setBusy(false));
    };

    const disable = () => {
        if (busy) return;
        const v = code.trim();
        if (!/^\d{6}$/.test(v)) {
            message.warning('请输入 6 位数字 TOTP 验证码');
            return;
        }
        setBusy(true);
        http.post('/api/totp/disable', {code: v})
            .then(resp => {
                const body = resp?.data || {};
                if (body.code === 200) {
                    message.success('TOTP 已关闭');
                    setCode('');
                    load();
                } else {
                    message.error(body.msg || '关闭 TOTP 失败');
                }
            })
            .catch(() => message.error('关闭 TOTP 失败'))
            .finally(() => setBusy(false));
    };

    return (
        <div style={{marginTop: 24, paddingTop: 16, borderTop: '1px solid rgba(127,127,127,.25)'}}>
            <Typography.Title level={5}>TOTP 两步验证</Typography.Title>
            <div style={{marginBottom: 12, color: 'var(--text2)', fontSize: 13}}>
                启用后登录面板需要输入验证器 App 中的 6 位动态验证码。
            </div>
            <div style={{marginBottom: 12}}>
                {status.enabled ? '当前状态：已启用' : '当前状态：未启用'}
            </div>
            <div style={{marginBottom: 12, fontSize: 12, color: 'var(--text2)'}}>
                服务器时间：{status.serverTime || ''}，请确保手机时间与服务器一致
            </div>
            {!status.enabled ? (
                <div>
                    {!setupData ? (
                        <Button type="primary" loading={busy} onClick={startSetup}>生成 TOTP 绑定密钥</Button>
                    ) : (
                        <div>
                            <div style={{marginBottom: 6}}>1. 在验证器 App 中添加以下密钥（TOTP，6 位数字，SHA1，30 秒周期）：</div>
                            <div style={{
                                fontFamily: 'monospace',
                                fontSize: 15,
                                wordBreak: 'break-all',
                                padding: '8px 10px',
                                borderRadius: 6,
                                background: 'rgba(127,127,127,.12)',
                                userSelect: 'all',
                            }}>{setupData.secret}</div>
                            <Button size="small" style={{marginTop: 8}} onClick={() => copy(setupData.secret)}>复制密钥</Button>
                            <div style={{
                                marginTop: 6,
                                marginBottom: 10,
                                fontSize: 12,
                                color: 'var(--text2)',
                                wordBreak: 'break-all',
                                userSelect: 'all',
                            }}>{setupData.otpauth}</div>
                            <div style={{marginBottom: 6}}>2. 输入验证器当前显示的 6 位验证码完成启用：</div>
                            <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                                <input value={code} onChange={e => setCode(e.target.value)} placeholder="6 位验证码" maxLength={6} inputMode="numeric" autoComplete="one-time-code" style={fieldStyle}/>
                                <Button type="primary" loading={busy} onClick={enable}>确认启用</Button>
                                <Button onClick={() => {
                                    setSetupData(null);
                                    setCode('');
                                }}>取消</Button>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                <div>
                    <div style={{marginBottom: 6}}>关闭 TOTP 需要验证当前验证器中的 6 位动态码：</div>
                    <div style={{display: 'flex', gap: 8, flexWrap: 'wrap'}}>
                        <input value={code} onChange={e => setCode(e.target.value)} placeholder="6 位验证码" maxLength={6} inputMode="numeric" autoComplete="one-time-code" style={fieldStyle}/>
                        <Button danger loading={busy} onClick={disable}>验证并关闭 TOTP</Button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default () => {
    const {t} = useTranslation();

    const [loading, setLoading] = useState(false);
    const [avatar, setAvatar] = useState('');
    const [uploadBusy, setUploadBusy] = useState(false);
    const fileRef = useRef(null);
    const [form] = Form.useForm();

    useEffect(() => {
        setLoading(true);
        getUserInfoApi()
            .then(resp => {
                if (resp.code === 200) {
                    form.setFieldsValue(resp.data);
                    setAvatar(resp.data && resp.data.photoURL || '');
                }
                setLoading(false);
            });
    }, []);

    const uploadAvatar = (file) => {
        if (!file) return;
        if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) {
            message.warning('仅支持 JPG、PNG、WEBP、GIF 格式的图片');
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            message.warning('头像图片不能超过 5MB');
            return;
        }
        setUploadBusy(true);
        const fd = new FormData();
        fd.append('file', file);
        fetch('/api/user/avatar', {method: 'POST', body: fd, credentials: 'include'})
            .then(resp => resp.json())
            .then(resp => {
                if (resp && resp.code === 200) {
                    message.success('头像上传成功');
                    const photoURL = resp.data && resp.data.photoURL || '';
                    setAvatar(photoURL);
                    form.setFieldsValue({photoURL});
                    setTimeout(() => location.reload(), 400);
                } else {
                    message.error(resp && resp.msg || '头像上传失败');
                }
            })
            .catch(() => message.error('头像上传失败'))
            .finally(() => setUploadBusy(false));
    };

    const removeAvatar = () => {
        if (uploadBusy) return;
        setUploadBusy(true);
        fetch('/api/user/avatar', {method: 'DELETE', credentials: 'include'})
            .then(resp => resp.json())
            .then(resp => {
                if (resp && resp.code === 200) {
                    message.success('头像已移除');
                    setAvatar('');
                    form.setFieldsValue({photoURL: ''});
                    setTimeout(() => location.reload(), 400);
                } else {
                    message.error(resp && resp.msg || '移除头像失败');
                }
            })
            .catch(() => message.error('移除头像失败'))
            .finally(() => setUploadBusy(false));
    };

    function updateUserInfo() {
        form.validateFields().then(() => {
            const data = form.getFieldsValue();
            updateUserApi("", data)
                .then(resp => {
                    if (resp.code === 200) {
                        message.success(t('userProfile.save.ok'));
                    } else {
                        message.error(t('userProfile.save.error'), resp.msg);
                    }
                });
        }).catch(err => {
            message.error(err.errorFields[0].errors[0]);
        });
    }

    return <>
        <ProCard>
            <Typography.Title level={4}>{t('userProfile.title')}</Typography.Title>
            <Skeleton loading={loading} active>
                <div style={{display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18, flexWrap: 'wrap'}}>
                    {avatar ? (
                        <img src={avatar} alt="头像" style={{width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '1px solid rgba(127,127,127,.35)'}}/>
                    ) : (
                        <img src="/api/user/avatar?default=1" alt="默认头像" style={{width: 64, height: 64, borderRadius: '50%', objectFit: 'cover', border: '1px solid rgba(127,127,127,.35)'}}/>
                    )}
                    <input
                        ref={fileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        style={{display: 'none'}}
                        onChange={e => {
                            const file = e.target.files && e.target.files[0];
                            uploadAvatar(file);
                            e.target.value = '';
                        }}
                    />
                    <Button type="primary" loading={uploadBusy} onClick={() => {
                        fileRef.current && fileRef.current.click();
                    }}>上传头像</Button>
                    {avatar && <Button danger disabled={uploadBusy} onClick={removeAvatar}>移除头像</Button>}
                </div>
                <Form
                    form={form}
                    initialValues={{}}
                    layout="vertical"
                >
                    <Form.Item
                        label={t('init.photoURL')}
                        name="photoURL"
                    >
                        <Input/>
                    </Form.Item>
                    <Form.Item
                        label={t('init.username')}
                        name="username"
                        rules={[{required: true, message: t('userProfile.username.required')}]}
                    >
                        <Input/>
                    </Form.Item>
                    <Form.Item
                        label={t('init.displayName')}
                        name="displayName"
                        rules={[{required: true, message: t('userProfile.displayName.required')}]}
                    >
                        <Input/>
                    </Form.Item>
                    <Form.Item
                        label={t('init.password')}
                        name="password"
                        rules={[{required: true, message: t('userProfile.password.required')}]}
                    >
                        <Input/>
                    </Form.Item>
                </Form>
                <Button style={{margin: "0 auto", display: "block"}} type="primary" onClick={() => {
                    updateUserInfo();
                }}>
                    {t('cluster.save')}
                </Button>
                <TotpSetting/>
            </Skeleton>
        </ProCard>
    </>;
};
