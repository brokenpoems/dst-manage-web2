import {Image, Space} from "antd";
import aliPayImage from './alipay.jpg';
import wechatpayImage from './wechatpay.png';
import qqgroup from './qqgroup.png'
import {useTranslation} from "react-i18next";

export default () => {
    const {t} = useTranslation()

    return (
        <div>
            <h1>{t('github.pageTitle')}</h1>
            <strong>{t('github.noCommercialUse')}</strong>
            <br/>
            <div>
                {t('github.licenseLabel')}
                <a
                    target={'_blank'}
                    href={'https://github.com/hujinbo23/dst-admin-go/blob/main/LICENSE'}
                    rel="noreferrer"
                >
                    GPL-3.0 license
                </a>
            </div>
            <div>
                {t('github.addressLabel')}
                <a
                    target={'_blank'}
                    href={"https://github.com/hujinbo23/dst-admin-go"}
                    rel="noreferrer"
                >
                    {"https://github.com/hujinbo23/dst-admin-go"}
                </a>
            </div>
            <br/>
            <div>
                <h3>{t('github.buyCoffee')}</h3>
                <Space size={32} wrap>
                    <Image style={{borderRadius: '4px'}} width={160} src={aliPayImage}/>
                    <Image style={{borderRadius: '4px'}} width={160} src={wechatpayImage}/>
                </Space>
            </div>

            <div>
                <h3>{t('github.qqGroupFeedback')}</h3>
                <Image style={{borderRadius: '4px'}} width={160} src={qqgroup}/>
            </div>
        </div>
    )
}
