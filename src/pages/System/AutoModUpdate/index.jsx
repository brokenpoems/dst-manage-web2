import {Alert, Button, Form, InputNumber, message, Skeleton, Spin, Switch} from "antd";
import React, {useEffect, useState} from "react";
import {useTranslation} from "react-i18next";
import {getAutoModUpdateConfigApi, saveAutoModUpdateConfigApi} from "../../../api/autoCheckApi.jsx";

export default () => {
    const {t} = useTranslation()
    const [form] = Form.useForm()
    const [spin, setSpin] = useState(false)
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        setLoading(true)
        getAutoModUpdateConfigApi()
            .then(resp => {
                if (resp.code === 200 && resp.data) {
                    form.setFieldsValue({
                        ...resp.data,
                        enable: resp.data.enable === 1,
                    })
                } else {
                    message.warning(resp.msg || '获取自动mod更新配置失败')
                }
            })
            .catch(() => {
                message.error('获取自动mod更新配置失败')
            })
            .finally(() => setLoading(false))
    }, [])

    function saveAutoModUpdate() {
        const data = form.getFieldValue()
        setSpin(true)
        saveAutoModUpdateConfigApi(data)
            .then(resp => {
                if (resp.code === 200) {
                    message.success(t('backup.save.ok'))
                    if (resp.data) {
                        form.setFieldsValue({
                            ...resp.data,
                            enable: resp.data.enable === 1,
                        })
                    }
                } else {
                    message.error(t('backup.save.error'))
                    message.warning(resp.msg)
                }
                setSpin(false)
            })
            .catch(() => {
                message.error(t('backup.save.error'))
                setSpin(false)
            })
    }

    return (
        <Spin spinning={spin}>
            <Alert
                type="info"
                showIcon
                style={{marginBottom: 16}}
                message="自动mod更新（系统级定时任务，全局生效）"
                description="针对本地已订阅的模组列表生效，不区分当前存档。按设定间隔检查本地已订阅模组在 Steam 上是否有更新，检测到更新时会自动重新下载更新。"
            />
            <Skeleton loading={loading} active>
                <Form
                    form={form}
                    labelCol={{span: 3}}
                    initialValues={{
                        enable: false,
                        interval: 20,
                    }}
                >
                    <Form.Item
                        label={t('setting.autoGameDown.enable')}
                        name='enable'
                        valuePropName="checked"
                    >
                        <Switch checkedChildren={t('switch.open')}
                                unCheckedChildren={t('switch.close')}/>
                    </Form.Item>
                    <Form.Item
                        label={t('setting.detectionInterval.label')}
                        name='interval'
                    >
                        <InputNumber
                            addonAfter={t('backup.snapshotBackup.interval.minute')}
                            style={{width: 120}}
                            min={1}
                            placeholder={t('setting.detectionInterval.placeholder')}/>
                    </Form.Item>
                    <Form.Item label={t('panel.action')}>
                        <Button type={'primary'} onClick={() => saveAutoModUpdate()}>
                            {t('backup.save')}
                        </Button>
                    </Form.Item>
                </Form>
            </Skeleton>
        </Spin>
    )
}
