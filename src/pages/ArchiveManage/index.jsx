import {Alert, Card} from "antd";
import ArchiveSelect from "../../components/ArchiveSelect.tsx";

export default function ArchiveManage() {
    return <Card title="存档管理">
        <Alert
            type="info"
            showIcon
            message="管理面板当前操作的存档。"
            description="在列表中点击对应存档的「切换存档」按钮才会切换，切换后页面会刷新；当前存档不允许删除，可删除其他存档。这里只影响面板显示与操作，不会停止其他存档。"
        />
        <div style={{marginTop: 16}}>
            <ArchiveSelect/>
        </div>
    </Card>
}
